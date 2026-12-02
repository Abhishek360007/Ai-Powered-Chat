package com.abhishek.aichat.config;

import com.abhishek.aichat.dto.ChatRequest.ResponseSettings;
import org.springframework.ai.openai.OpenAiChatOptions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;

@Component
public class ModelSettings {
    private final Catalog catalog;
    private final boolean usesCompletionTokens;

    public ModelSettings(@Value("${spring.ai.openai.chat.options.model}") String defaultModel,
                         @Value("${spring.ai.openai.chat.options.temperature}") double defaultTemperature,
                         @Value("${spring.ai.openai.base-url}") String baseUrl,
                         @Value("${AI_AVAILABLE_MODELS:}") String additionalModels) {
        var models = Stream.concat(Stream.of(defaultModel), Arrays.stream(additionalModels.split(",")))
                .map(String::trim).filter(model -> !model.isEmpty()).distinct().toList();
        this.catalog = new Catalog(defaultModel, defaultTemperature, models);
        String host = URI.create(baseUrl).getHost();
        this.usesCompletionTokens = "api.groq.com".equalsIgnoreCase(host) || "api.openai.com".equalsIgnoreCase(host);
    }

    public Catalog catalog() {
        return catalog;
    }

    public OpenAiChatOptions.Builder options(ResponseSettings settings) {
        var options = OpenAiChatOptions.builder();
        if (settings.model() != null) {
            if (!catalog.models().contains(settings.model())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a model enabled on this server.");
            }
            options.model(settings.model());
        }
        if (settings.temperature() != null) {
            options.temperature(settings.temperature());
        }
        if (settings.maxTokens() != null) {
            if (usesCompletionTokens) {
                options.maxCompletionTokens(settings.maxTokens());
            } else {
                options.maxTokens(settings.maxTokens());
            }
        }
        return options;
    }

    public record Catalog(String defaultModel, double defaultTemperature, List<String> models) {}
}
