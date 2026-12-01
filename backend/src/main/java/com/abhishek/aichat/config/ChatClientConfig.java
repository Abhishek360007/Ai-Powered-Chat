package com.abhishek.aichat.config;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.memory.MessageWindowChatMemory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ChatClientConfig {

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
}
