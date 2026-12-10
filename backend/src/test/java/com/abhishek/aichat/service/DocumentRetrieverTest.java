package com.abhishek.aichat.service;

import com.abhishek.aichat.dto.ChatRequest.DocumentContext;
import com.abhishek.aichat.dto.ChatRequest.DocumentSection;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DocumentRetrieverTest {

    @Test
    void keepsAllSectionsWhenUnderCharacterBudget() {
        var doc = new DocumentContext(
                "guide.pdf",
                "Short overview\n\nShort details",
                List.of(
                        new DocumentSection("p1", "Page 1", 1, "Overview", null, null, "Short overview"),
                        new DocumentSection("p2", "Page 2", 2, "Details", null, null, "Short details")
                ));

        var plan = DocumentRetriever.selectRelevantSections("overview", List.of(doc), 1000);
        assertFalse(plan.filtered());
        assertEquals(2, plan.selected().size());
    }

    @Test
    void selectsRelevantPagesFromLargeMultiPageDocument() {
        List<DocumentSection> sections = new ArrayList<>();
        String filler = "General architecture notes about standard HTTP routing and static caching. ".repeat(14);
        for (int page = 1; page <= 25; page++) {
            String text = page == 19
                    ? "Kubernetes pod autoscaling uses custom Prometheus metrics with a 30 second cooldown window."
                    : filler + "Page " + page + ".";
            String title = page == 19 ? "Autoscaling Policy" : "General Notes " + page;
            sections.add(new DocumentSection("p" + page, "Page " + page, page, title, null, null, text));
        }

        var doc = new DocumentContext("handbook.pdf", "Large manual", sections);
        var plan = DocumentRetriever.selectRelevantSections(
                "How does Kubernetes pod autoscaling work and what is the cooldown?",
                List.of(doc),
                3_000);

        assertTrue(plan.filtered());
        assertEquals(25, plan.totalSections());
        assertTrue(plan.selected().stream().anyMatch(item -> "p19".equals(item.section().ref())));
    }

    @Test
    void chunksAndRetrievesLargeUnsectionedPlainText() {
        StringBuilder huge = new StringBuilder();
        for (int i = 1; i <= 20; i++) {
            if (i == 14) {
                huge.append("Encryption keys rotate every 90 days using KMS envelope encryption.\n\n");
            } else {
                huge.append("Routine operational checklist item ").append(i).append(". ".repeat(60)).append("\n\n");
            }
        }

        var doc = new DocumentContext("ops.txt", huge.toString());
        var plan = DocumentRetriever.selectRelevantSections("KMS encryption key rotation", List.of(doc), 2_500);

        assertTrue(plan.filtered());
        assertTrue(plan.selected().stream().anyMatch(item -> item.section().content().contains("KMS envelope encryption")));
    }
}
