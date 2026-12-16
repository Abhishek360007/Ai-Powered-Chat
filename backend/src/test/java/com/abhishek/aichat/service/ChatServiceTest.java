package com.abhishek.aichat.service;

import com.abhishek.aichat.dto.ChatRequest;
import com.abhishek.aichat.dto.ChatRequest.DocumentContext;
import com.abhishek.aichat.dto.ChatRequest.DocumentSection;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ChatServiceTest {

    @Test
    void formatsDocumentSectionsWithCitationIds() {
        var request = new ChatRequest(
                "How are retries configured?",
                "conv-1",
                null,
                null,
                List.of(new DocumentContext(
                        "guide.pdf",
                        "Page 1 text\n\nRetry with backoff.",
                        List.of(
                                new DocumentSection("p1", "Page 1", 1, "Overview", null, null, "Page 1 text"),
                                new DocumentSection("p2", "Page 2", 2, "Retry Policy", null, null, "Retry with backoff.")
                        ))));

        String prompt = ChatService.messageWithDocuments(request);

        assertTrue(prompt.contains("=== [D1] guide.pdf ==="));
        assertTrue(prompt.contains("[D1:p1 | Page 1 — Overview]\nPage 1 text"));
        assertTrue(prompt.contains("[D1:p2 | Page 2 — Retry Policy]\nRetry with backoff."));
        assertTrue(prompt.contains("[D1:p2]"));
    }

    @Test
    void fallsBackToSingleSectionWhenSectionsOmitted() {
        var request = new ChatRequest(
                "Summarize this",
                "conv-1",
                null,
                null,
                List.of(new DocumentContext("notes.txt", "Plain notes.")));

        String prompt = ChatService.messageWithDocuments(request);

        assertTrue(prompt.contains("=== [D1] notes.txt ==="));
        assertTrue(prompt.contains("[D1:s1 | Full document]\nPlain notes."));
    }

    @Test
    void returnsOriginalMessageWhenNoDocumentsAttached() {
        var request = new ChatRequest("Hello", "conv-1", null, null, null);
        assertEquals("Hello", ChatService.messageWithDocuments(request));
    }

    @Test
    void resolvesTrimmedPersonaSystemPromptOrNullWhenBlank() {
        var blankRequest = new ChatRequest(
                "Hello",
                "conv-1",
                null,
                new ChatRequest.ResponseSettings(null, 0.3, null, "   "),
                null);
        assertNull(ChatService.resolveCustomSystemPrompt(blankRequest));

        var personaRequest = new ChatRequest(
                "Review this",
                "conv-1",
                null,
                new ChatRequest.ResponseSettings(null, 0.2, 1024, "  You are a strict Java reviewer.  "),
                null);
        assertEquals("You are a strict Java reviewer.", ChatService.resolveCustomSystemPrompt(personaRequest));
    }
}
