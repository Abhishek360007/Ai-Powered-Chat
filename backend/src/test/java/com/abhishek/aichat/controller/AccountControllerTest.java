package com.abhishek.aichat.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:account-test")
@AutoConfigureMockMvc
class AccountControllerTest {
    @Autowired
    private MockMvc mvc;

    @Test
    void historyIsPrivateAndAvailableAfterSigningInAgain() throws Exception {
        MockHttpSession firstSession = authenticate("register", "nova-test");
        var save = account(post("/api/account/history")).session(firstSession)
                .header("X-Nova-Account", "nova-test")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"version":0,"conversations":[{"id":"chat-1","title":"My saved chat",
                        "messages":[{"id":"turn-1","role":"user","content":"Hello","createdAt":1,"stopped":false}],
                        "updatedAt":1,"pinned":false,"archived":false}]}
                        """);
        mvc.perform(save).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        mvc.perform(save).andExpect(status().isConflict());

        MockHttpSession secondSession = authenticate("login", "nova-test");
        mvc.perform(account(get("/api/account/history")).session(secondSession)
                        .header("X-Nova-Account", "nova-test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversations[0].messages[0].content").value("Hello"));
        mvc.perform(account(get("/api/account/history")).session(secondSession)
                        .header("X-Nova-Account", "nova-test").param("version", "1"))
                .andExpect(status().isNoContent());

        MockHttpSession otherSession = authenticate("register", "another-nova-test");
        mvc.perform(account(get("/api/account/history")).session(otherSession)
                        .header("X-Nova-Account", "nova-test"))
                .andExpect(status().isUnauthorized());
        mvc.perform(account(get("/api/account/history")).header("X-Nova-Account", "nova-test"))
                .andExpect(status().isUnauthorized());

        mvc.perform(account(delete("/api/account/history")).header("X-Nova-Account", "nova-test"))
                .andExpect(status().isUnauthorized());

        mvc.perform(account(delete("/api/account/history")).session(secondSession)
                        .header("X-Nova-Account", "nova-test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(2));

        mvc.perform(account(get("/api/account/history")).session(secondSession)
                        .header("X-Nova-Account", "nova-test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversations").isEmpty());
    }

    private MockHttpSession authenticate(String endpoint, String username) throws Exception {
        return (MockHttpSession) mvc.perform(account(post("/api/account/" + endpoint))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"local-test-passphrase"}
                                """.formatted(username)))
                .andExpect(status().is2xxSuccessful())
                .andReturn().getRequest().getSession(false);
    }

    private static MockHttpServletRequestBuilder account(MockHttpServletRequestBuilder request) {
        return request.header("X-Nova-Request", "1");
    }
}
