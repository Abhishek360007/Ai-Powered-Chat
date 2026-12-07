package com.abhishek.aichat.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:share-test;DB_CLOSE_DELAY=-1",
        "app.cors.allowed-origins=http://localhost:5173"
})
class ShareControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper json;

    @Test
    void createsReadsUpdatesAndRevokesShareLink() throws Exception {
        String createBody = """
                {
                  "conversationId": "conv-123",
                  "title": "Architecture Q&A",
                  "redacted": true,
                  "hiddenCount": 1,
                  "documentsHidden": true,
                  "messages": [
                    {"id": "m1", "role": "user", "content": "My key is [REDACTED · API key]", "createdAt": 1700000000000},
                    {"id": "m2", "role": "assistant", "content": "Keep keys secret.", "createdAt": 1700000001000}
                  ]
                }
                """;

        var createResult = mockMvc.perform(post("/api/shares")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.manageToken").isNotEmpty())
                .andExpect(jsonPath("$.redacted").value(true))
                .andExpect(jsonPath("$.hiddenCount").value(1))
                .andReturn();

        var created = json.readTree(createResult.getResponse().getContentAsString());
        String token = created.get("token").asText();
        String manageToken = created.get("manageToken").asText();

        // Public read does not expose manageToken
        mockMvc.perform(get("/api/shares/" + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Architecture Q&A"))
                .andExpect(jsonPath("$.redacted").value(true))
                .andExpect(jsonPath("$.hiddenCount").value(1))
                .andExpect(jsonPath("$.documentsHidden").value(true))
                .andExpect(jsonPath("$.messages[0].content").value("My key is [REDACTED · API key]"))
                .andExpect(result -> org.hamcrest.MatcherAssert.assertThat(
                        result.getResponse().getContentAsString(),
                        not(containsString(manageToken))));

        // Unauthorized update and revoke fail
        mockMvc.perform(put("/api/shares/" + token)
                        .header("X-Nova-Share-Secret", "wrong-secret")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Tampered",
                                  "redacted": false,
                                  "hiddenCount": 0,
                                  "documentsHidden": false,
                                  "messages": [{"id": "m1", "role": "user", "content": "x", "createdAt": 1}]
                                }
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/shares/" + token))
                .andExpect(status().isForbidden());

        // Authorized update works
        mockMvc.perform(put("/api/shares/" + token)
                        .header("X-Nova-Share-Secret", manageToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Architecture Q&A (Updated)",
                                  "redacted": true,
                                  "hiddenCount": 2,
                                  "documentsHidden": true,
                                  "messages": [{"id": "m2", "role": "assistant", "content": "Keep keys secret.", "createdAt": 1700000001000}]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hiddenCount").value(2));

        // Authorized revoke scrubs and returns 410 Gone on subsequent reads
        mockMvc.perform(delete("/api/shares/" + token)
                        .header("X-Nova-Share-Secret", manageToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/shares/" + token))
                .andExpect(status().isGone());
    }
}
