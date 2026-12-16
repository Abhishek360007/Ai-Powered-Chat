package com.abhishek.aichat.controller;

import com.abhishek.aichat.dto.ChatResponse;
import com.abhishek.aichat.dto.ChatRequest;
import com.abhishek.aichat.service.ChatService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ChatController.class)
@TestPropertySource(properties = "app.cors.allowed-origins=http://localhost:5173")
class ChatControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ChatService chatService;

    @Test
    void returnsReplyFromService() throws Exception {
        when(chatService.chat(eq("Hello"), any()))
                .thenReturn(new ChatResponse("abc-123", "Hi there!", Instant.now()));

        mockMvc.perform(post("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Hello\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversationId").value("abc-123"))
                .andExpect(jsonPath("$.reply").value("Hi there!"));
    }

    @Test
    void rejectsBlankMessage() throws Exception {
        mockMvc.perform(post("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Message must not be empty"));
    }

    @Test
    void routesDocumentRequestsThroughConfiguredChat() throws Exception {
        when(chatService.chatConfigured(any(ChatRequest.class)))
                .thenReturn(new ChatResponse("abc-123", "The document says hello.", Instant.now()));

        mockMvc.perform(post("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"message":"What does this say?","documents":[
                                  {"name":"notes.txt","content":"Hello from the document."}
                                ]}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("The document says hello."));

        verify(chatService).chatConfigured(any(ChatRequest.class));
    }

    @Test
    void acceptsDocumentSectionsInChatRequest() throws Exception {
        when(chatService.chatConfigured(any(ChatRequest.class)))
                .thenReturn(new ChatResponse("abc-123", "See [D1:p2].", Instant.now()));

        mockMvc.perform(post("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "message": "Which page covers retries?",
                                  "documents": [{
                                    "name": "guide.pdf",
                                    "content": "Overview\\n\\nRetry policy uses exponential backoff.",
                                    "sections": [
                                      {"ref": "p1", "label": "Page 1", "page": 1, "title": "Overview", "content": "Overview"},
                                      {"ref": "p2", "label": "Page 2", "page": 2, "title": "Retries", "content": "Retry policy uses exponential backoff."}
                                    ]
                                  }]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("See [D1:p2]."));

        verify(chatService).chatConfigured(any(ChatRequest.class));
    }

    @Test
    void rejectsMalformedBody() throws Exception {
        mockMvc.perform(post("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("not json"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void clearsConversation() throws Exception {
        mockMvc.perform(delete("/api/chat/abc-123"))
                .andExpect(status().isNoContent());

        verify(chatService).clear("abc-123");
    }

    @Test
    void routesCustomPersonaSystemPromptThroughConfiguredChat() throws Exception {
        when(chatService.chatConfigured(any(ChatRequest.class)))
                .thenReturn(new ChatResponse("abc-123", "Persona reply.", Instant.now()));

        mockMvc.perform(post("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "message": "Review my controller",
                                  "settings": {
                                    "temperature": 0.2,
                                    "systemPrompt": "You are a Spring Boot reviewer."
                                  }
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("Persona reply."));

        verify(chatService).chatConfigured(any(ChatRequest.class));
    }

    @Test
    void rejectsOversizedPersonaSystemPrompt() throws Exception {
        String tooLong = "x".repeat(4001);
        mockMvc.perform(post("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Hi\",\"settings\":{\"systemPrompt\":\"" + tooLong + "\"}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("System prompt must be at most 4000 characters"));
    }
}
