package com.abhishek.aichat.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/shares")
public class ShareController {

    private static final String USERNAME = "nova.username";
    private static final int MAX_PAYLOAD_SIZE = 1_000_000;
    private static final Pattern TOKEN_PATTERN = Pattern.compile("[a-zA-Z0-9_-]{8,64}");

    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final SecureRandom random = new SecureRandom();

    public ShareController(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ShareCreated create(@Valid @RequestBody CreateShareRequest body, HttpServletRequest request) {
        String serialized = serializePayload(body.messages());
        String token = randomToken();
        String manageToken = randomToken();
        Instant now = Instant.now();

        jdbc.sql("""
                INSERT INTO shared_chats
                    (token, manage_token_hash, owner_username, conversation_id, title, payload,
                     redacted, hidden_count, documents_hidden, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """)
                .params(
                        token,
                        sha256Hex(manageToken),
                        sessionUsername(request),
                        body.conversationId(),
                        body.title().trim(),
                        serialized,
                        body.redacted(),
                        body.hiddenCount(),
                        body.documentsHidden(),
                        Timestamp.from(now))
                .update();

        return new ShareCreated(
                token,
                manageToken,
                body.title().trim(),
                body.redacted(),
                body.hiddenCount(),
                body.documentsHidden(),
                now);
    }

    @GetMapping("/{token}")
    public ResponseEntity<PublicShare> read(@PathVariable String token) {
        if (!TOKEN_PATTERN.matcher(token).matches()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Shared conversation not found.");
        }

        var row = jdbc.sql("""
                SELECT token, title, payload, redacted, hidden_count, documents_hidden, created_at, revoked_at
                FROM shared_chats WHERE token = ?
                """)
                .param(token)
                .query((rs, rowNum) -> new ShareRow(
                        rs.getString("token"),
                        null,
                        null,
                        rs.getString("title"),
                        rs.getString("payload"),
                        rs.getBoolean("redacted"),
                        rs.getInt("hidden_count"),
                        rs.getBoolean("documents_hidden"),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("revoked_at") == null ? null : rs.getTimestamp("revoked_at").toInstant()))
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shared conversation not found."));

        if (row.revokedAt() != null) {
            throw new ResponseStatusException(HttpStatus.GONE,
                    "This shared link was revoked by its owner and is no longer available.");
        }

        JsonNode messages = json.readTree(row.payload());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new PublicShare(
                        row.token(),
                        row.title(),
                        messages,
                        row.redacted(),
                        row.hiddenCount(),
                        row.documentsHidden(),
                        row.createdAt()));
    }

    @PutMapping("/{token}")
    public ShareUpdated update(@PathVariable String token,
                               @RequestHeader(value = "X-Nova-Share-Secret", required = false) String secret,
                               @Valid @RequestBody UpdateShareRequest body,
                               HttpServletRequest request) {
        ShareRow existing = requireAuthorizedShare(token, secret, request);
        if (existing.revokedAt() != null) {
            throw new ResponseStatusException(HttpStatus.GONE, "This shared link has already been revoked.");
        }
        String serialized = serializePayload(body.messages());
        jdbc.sql("""
                UPDATE shared_chats
                SET title = ?, payload = ?, redacted = ?, hidden_count = ?, documents_hidden = ?
                WHERE token = ? AND revoked_at IS NULL
                """)
                .params(
                        body.title().trim(),
                        serialized,
                        body.redacted(),
                        body.hiddenCount(),
                        body.documentsHidden(),
                        token)
                .update();

        return new ShareUpdated(
                token,
                body.title().trim(),
                body.redacted(),
                body.hiddenCount(),
                body.documentsHidden(),
                existing.createdAt());
    }

    @DeleteMapping("/{token}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable String token,
                       @RequestHeader(value = "X-Nova-Share-Secret", required = false) String secret,
                       HttpServletRequest request) {
        ShareRow existing = requireAuthorizedShare(token, secret, request);
        if (existing.revokedAt() != null) {
            return;
        }
        jdbc.sql("UPDATE shared_chats SET revoked_at = ?, payload = '[]' WHERE token = ?")
                .params(Timestamp.from(Instant.now()), token)
                .update();
    }

    private ShareRow requireAuthorizedShare(String token, String secret, HttpServletRequest request) {
        if (!TOKEN_PATTERN.matcher(token).matches()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Shared conversation not found.");
        }
        var row = jdbc.sql("""
                SELECT token, manage_token_hash, owner_username, title, payload,
                       redacted, hidden_count, documents_hidden, created_at, revoked_at
                FROM shared_chats WHERE token = ?
                """)
                .param(token)
                .query((rs, rowNum) -> new ShareRow(
                        rs.getString("token"),
                        rs.getString("manage_token_hash"),
                        rs.getString("owner_username"),
                        rs.getString("title"),
                        rs.getString("payload"),
                        rs.getBoolean("redacted"),
                        rs.getInt("hidden_count"),
                        rs.getBoolean("documents_hidden"),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("revoked_at") == null ? null : rs.getTimestamp("revoked_at").toInstant()))
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shared conversation not found."));

        String sessionUser = sessionUsername(request);
        boolean matchesUser = row.ownerUsername() != null && row.ownerUsername().equals(sessionUser);
        boolean matchesSecret = secret != null && !secret.isBlank()
                && constantTimeEquals(sha256Hex(secret), row.manageTokenHash());

        if (!matchesSecret && !matchesUser) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only the creator of this share link can update or revoke it.");
        }
        return row;
    }

    private String serializePayload(List<JsonNode> messages) {
        if (messages.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "At least one visible message is required to create a share link.");
        }
        String serialized = json.writeValueAsString(messages);
        if (serialized.length() > MAX_PAYLOAD_SIZE) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,
                    "This conversation is too large to share.");
        }
        return serialized;
    }

    private String randomToken() {
        byte[] bytes = new byte[24];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String sessionUsername(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session == null ? null : (String) session.getAttribute(USERNAME);
    }

    private static String sha256Hex(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private record ShareRow(
            String token,
            String manageTokenHash,
            String ownerUsername,
            String title,
            String payload,
            boolean redacted,
            int hiddenCount,
            boolean documentsHidden,
            Instant createdAt,
            Instant revokedAt) {}

    public record CreateShareRequest(
            @NotBlank @Size(max = 64) String conversationId,
            @NotBlank @Size(max = 400) String title,
            @NotNull @Size(min = 1, max = 500) List<@NotNull JsonNode> messages,
            boolean redacted,
            @Min(0) int hiddenCount,
            boolean documentsHidden) {}

    public record UpdateShareRequest(
            @NotBlank @Size(max = 400) String title,
            @NotNull @Size(min = 1, max = 500) List<@NotNull JsonNode> messages,
            boolean redacted,
            @Min(0) int hiddenCount,
            boolean documentsHidden) {}

    public record ShareCreated(
            String token,
            String manageToken,
            String title,
            boolean redacted,
            int hiddenCount,
            boolean documentsHidden,
            Instant createdAt) {}

    public record ShareUpdated(
            String token,
            String title,
            boolean redacted,
            int hiddenCount,
            boolean documentsHidden,
            Instant createdAt) {}

    public record PublicShare(
            String token,
            String title,
            JsonNode messages,
            boolean redacted,
            int hiddenCount,
            boolean documentsHidden,
            Instant createdAt) {}
}
