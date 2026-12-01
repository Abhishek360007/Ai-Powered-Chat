package com.abhishek.aichat.service;

import com.abhishek.aichat.dto.ChatChunk;
import com.abhishek.aichat.dto.ChatRequest.HistoryMessage;
import com.abhishek.aichat.dto.ChatResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.advisor.MessageChatMemoryAdvisor;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Flux;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class ChatService {

    private static final Logger log = LoggerFactory.getLogger(ChatService.class);
    private static final String STREAM_ERROR =
            "The AI service is unavailable right now. Please try again in a moment.";

    private final ChatClient chatClient;
    private final ChatMemory chatMemory;
    private final MessageChatMemoryAdvisor memoryAdvisor;

    public ChatService(ChatClient chatClient, ChatMemory chatMemory) {
        this.chatClient = chatClient;
        this.chatMemory = chatMemory;
        this.memoryAdvisor = MessageChatMemoryAdvisor.builder(chatMemory).build();
    }

    public ChatResponse chat(String message, String conversationId) {
        String id = resolveConversationId(conversationId);
        String reply = chatClient.prompt()
                .user(message)
                .advisors(a -> a.advisors(memoryAdvisor).param(ChatMemory.CONVERSATION_ID, id))
                .call()
                .content();
        return new ChatResponse(id, reply, Instant.now());
    }

    public Flux<ChatChunk> stream(String message, String conversationId) {
        String id = resolveConversationId(conversationId);
        return chatClient.prompt()
                .user(message)
                .advisors(a -> a.advisors(memoryAdvisor).param(ChatMemory.CONVERSATION_ID, id))
                .stream().content()
                .transform(tokens -> chunks(id, tokens));
    }

    public Flux<ChatChunk> streamWithHistory(String message, String conversationId, List<HistoryMessage> history) {
        String id = resolveConversationId(conversationId);
        List<Message> messages = history.stream()
                .<Message>map(turn -> "user".equals(turn.role())
                        ? new UserMessage(turn.content()) : new AssistantMessage(turn.content()))
                .toList();
        return chunks(id, chatClient.prompt().messages(messages).user(message).stream().content());
    }

    private static Flux<ChatChunk> chunks(String id, Flux<String> tokens) {
        return tokens
                .map(token -> ChatChunk.token(id, token))
                .concatWithValues(ChatChunk.end(id))
                .onErrorResume(ex -> {
                    log.error("Streaming chat failed for conversation {}", id, ex);
                    return Flux.just(ChatChunk.failure(id, STREAM_ERROR));
                });
    }

    public void clear(String conversationId) {
        chatMemory.clear(conversationId);
    }

    private static String resolveConversationId(String conversationId) {
        return StringUtils.hasText(conversationId) ? conversationId : UUID.randomUUID().toString();
    }
}
