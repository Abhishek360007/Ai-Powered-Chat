package com.abhishek.aichat.dto;

import jakarta.validation.Valid;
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

        @Size(max = 20) List<@NotNull @Valid HistoryMessage> history) {
    public record HistoryMessage(
            @NotBlank @Pattern(regexp = "user|assistant") String role,
            @NotBlank @Size(max = 16000) String content) {}
}
