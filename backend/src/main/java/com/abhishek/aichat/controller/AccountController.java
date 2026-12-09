package com.abhishek.aichat.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping(value = "/api/account", headers = "X-Nova-Request=1")
public class AccountController {
    private static final String USERNAME = "nova.username";
    private static final int MAX_HISTORY_SIZE = 1_000_000;

    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final Pbkdf2PasswordEncoder passwords =
            Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    private final String unknownAccountHash = passwords.encode("unknown-account");

    public AccountController(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public Account register(@Valid @RequestBody Credentials credentials, HttpServletRequest request) {
        String username = credentials.username().toLowerCase(Locale.ROOT);
        try {
            jdbc.sql("INSERT INTO accounts (username, password_hash) VALUES (?, ?)")
                    .params(username, passwords.encode(credentials.password())).update();
        } catch (DuplicateKeyException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That username is already taken.");
        }
        return signIn(request, username);
    }

    @PostMapping("/login")
    public Account login(@Valid @RequestBody Credentials credentials, HttpServletRequest request) {
        String username = credentials.username().toLowerCase(Locale.ROOT);
        var hash = jdbc.sql("SELECT password_hash FROM accounts WHERE username = ?")
                .param(username).query(String.class).optional();
        if (!passwords.matches(credentials.password(), hash.orElse(unknownAccountHash)) || hash.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Username or password is incorrect.");
        }
        return signIn(request, username);
    }

    @GetMapping
    public Account current(HttpServletRequest request) {
        return new Account(username(request));
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request, @RequestHeader("X-Nova-Account") String expected) {
        requireAccount(request, expected);
        request.getSession(false).invalidate();
    }

    @GetMapping("/history")
    public ResponseEntity<History> history(HttpServletRequest request,
                                           @RequestHeader("X-Nova-Account") String expected,
                                           @RequestParam(defaultValue = "-1") long version) {
        var history = jdbc.sql("""
                SELECT history_version, history FROM accounts WHERE username = ? AND history_version <> ?
                """).params(requireAccount(request, expected), version)
                .query((rs, row) -> new History(rs.getLong("history_version"), json.readValue(
                        rs.getString("history"), new TypeReference<List<Conversation>>() {})))
                .optional();
        return history.map(value -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value))
                .orElseGet(() -> ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build());
    }

    @PostMapping("/history")
    public Revision saveHistory(HttpServletRequest request, @RequestHeader("X-Nova-Account") String expected,
                                @Valid @RequestBody History history) {
        String username = requireAccount(request, expected);
        String serialized = json.writeValueAsString(history.conversations());
        if (serialized.length() > MAX_HISTORY_SIZE) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,
                    "History is full. Export and remove older chats to continue syncing.");
        }
        int updated = jdbc.sql("""
                UPDATE accounts SET history = ?, history_version = history_version + 1
                WHERE username = ? AND history_version = ?
                """).params(serialized, username, history.version()).update();
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This account's history changed on another device.");
        }
        return new Revision(history.version() + 1);
    }

    @DeleteMapping("/history")
    public Revision clearHistory(HttpServletRequest request, @RequestHeader("X-Nova-Account") String expected) {
        String username = requireAccount(request, expected);
        Long nextVersion = jdbc.sql("""
                SELECT history_version + 1 FROM accounts WHERE username = ?
                """).param(username).query(Long.class).single();
        jdbc.sql("""
                UPDATE accounts SET history = '[]', history_version = ? WHERE username = ?
                """).params(nextVersion, username).update();
        return new Revision(nextVersion);
    }

    private static Account signIn(HttpServletRequest request, String username) {
        HttpSession previous = request.getSession(false);
        if (previous != null) {
            previous.invalidate();
        }
        request.getSession(true).setAttribute(USERNAME, username);
        return new Account(username);
    }

    private static String requireAccount(HttpServletRequest request, String expected) {
        String username = username(request);
        if (username == null || !username.equals(expected)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        return username;
    }

    private static String username(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session == null ? null : (String) session.getAttribute(USERNAME);
    }

    public record Credentials(
            @NotBlank @Pattern(regexp = "[a-zA-Z0-9_-]{3,32}",
                    message = "Use 3 to 32 letters, numbers, underscores or hyphens for your username.")
            String username,
            @NotNull @Size(min = 12, max = 128, message = "Use a password with 12 to 128 characters.")
            String password) {}

    public record Account(String username) {}
    public record Revision(long version) {}
    public record History(@PositiveOrZero long version,
                          @NotNull @Size(max = 1000) List<@NotNull @Valid Conversation> conversations) {}
    public record Conversation(@NotBlank @Size(max = 64) String id, @NotBlank @Size(max = 4000) String title,
                               @NotNull List<@NotNull @Valid StoredMessage> messages, long updatedAt,
                               boolean pinned, boolean archived) {}
    public record StoredMessage(@NotBlank @Size(max = 64) String id, @NotBlank @Pattern(regexp = "user|assistant")
                                String role, @NotNull String content, long createdAt, String error,
                                boolean stopped) {}
}
