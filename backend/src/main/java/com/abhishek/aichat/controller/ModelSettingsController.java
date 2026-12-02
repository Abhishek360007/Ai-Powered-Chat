package com.abhishek.aichat.controller;

import com.abhishek.aichat.config.ModelSettings;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ModelSettingsController {
    private final ModelSettings settings;

    public ModelSettingsController(ModelSettings settings) {
        this.settings = settings;
    }

    @GetMapping("/api/chat/settings")
    public ModelSettings.Catalog settings() {
        return settings.catalog();
    }
}
