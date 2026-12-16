package com.abhishek.aichat.config;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.memory.MessageWindowChatMemory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

@Configuration
public class ChatClientConfig {

    public static final int MAX_SYSTEM_PROMPT_CHARS = 4000;

    @Bean
    public ChatMemory chatMemory(ChatProperties properties) {
        return MessageWindowChatMemory.builder()
                .maxMessages(properties.memoryWindow())
                .build();
    }

    @Bean
    public ChatClient chatClient(ChatClient.Builder builder, ChatProperties properties) {
        return builder
                .defaultSystem(properties.systemPrompt())
                .build();
    }

    /** Normalizes an optional persona system prompt override, returning null when blank. */
    public static String resolveSystemPrompt(String customPrompt) {
        if (!StringUtils.hasText(customPrompt)) {
            return null;
        }
        String trimmed = customPrompt.trim();
        return trimmed.length() > MAX_SYSTEM_PROMPT_CHARS
                ? trimmed.substring(0, MAX_SYSTEM_PROMPT_CHARS)
                : trimmed;
    }
}
