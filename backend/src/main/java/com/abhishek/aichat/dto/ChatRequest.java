package com.abhishek.aichat.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ChatRequest(
        @NotBlank(message = "Message must not be empty")
        @Size(max = 4000, message = "Message must be at most 4000 characters")
        String message,

        @Size(max = 64, message = "Conversation id is too long")
        String conversationId,

        @Size(max = 20) List<@NotNull @Valid HistoryMessage> history,

        @Valid ResponseSettings settings,

        @Size(max = 5, message = "At most 5 documents can be attached")
        List<@NotNull @Valid DocumentContext> documents) {
    public record HistoryMessage(
            @NotBlank @Pattern(regexp = "user|assistant") String role,
            @NotBlank @Size(max = 16000) String content) {}

    public record DocumentSection(
            @NotBlank @Size(max = 32) String ref,
            @NotBlank @Size(max = 160) String label,
            @Min(1) @Max(500) Integer page,
            @Size(max = 160) String title,
            @Min(1) Integer startLine,
            @Min(1) Integer endLine,
            @NotBlank @Size(max = 20000, message = "Each section must be at most 20000 characters")
            String content) {}

    public record DocumentContext(
            @NotBlank @Size(max = 255) String name,
            @NotBlank @Size(max = 250000, message = "Each document must be at most 250000 characters")
            String content,
            @Size(max = 500, message = "At most 500 sections per document")
            List<@NotNull @Valid DocumentSection> sections) {
        public DocumentContext(String name, String content) {
            this(name, content, null);
        }
    }

    public record ResponseSettings(
            @Size(max = 200) String model,
            @DecimalMin("0.0") @DecimalMax("2.0") Double temperature,
            @Min(1) @Max(4096) Integer maxTokens,
            @Size(max = 4000, message = "System prompt must be at most 4000 characters") String systemPrompt) {
        public ResponseSettings(String model, Double temperature, Integer maxTokens) {
            this(model, temperature, maxTokens, null);
        }
    }
}
