package com.abhishek.aichat.config;

import com.abhishek.aichat.dto.ChatRequest.ResponseSettings;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ModelSettingsTest {
    @Test
    void appliesGroqModelTemperatureAndCompletionLimit() {
        var models = new ModelSettings("primary", 0.7, "https://api.groq.com/openai/v1", "secondary, primary");
        assertEquals(java.util.List.of("primary", "secondary"), models.catalog().models());

        var options = models.options(new ResponseSettings("secondary", 0.0, 768)).build();
        assertEquals("secondary", options.getModel());
        assertEquals(0.0, options.getTemperature());
        assertEquals(768, options.getMaxCompletionTokens());
        assertNull(options.getMaxTokens());
    }

    @Test
    void appliesOllamaLimitAndRejectsUnknownModels() {
        var models = new ModelSettings("llama3.2:3b", 0.7, "http://ollama:11434/v1", "");
        var options = models.options(new ResponseSettings(null, null, 1536)).build();
        assertEquals(1536, options.getMaxTokens());
        assertNull(options.getMaxCompletionTokens());
        var error = assertThrows(ResponseStatusException.class,
                () -> models.options(new ResponseSettings("unknown", null, null)));
        assertEquals(400, error.getStatusCode().value());
    }
}
