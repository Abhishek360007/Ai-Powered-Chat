package com.abhishek.aichat.service;

import com.abhishek.aichat.dto.ChatRequest.DocumentContext;
import com.abhishek.aichat.dto.ChatRequest.DocumentSection;
import org.springframework.util.StringUtils;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Selects the most relevant document sections via BM25 when attached documents exceed the prompt budget.
 */
public final class DocumentRetriever {

    public static final int DEFAULT_CHAR_BUDGET = 16_000;
    private static final int CHUNK_TARGET_CHARS = 1_200;
    private static final Pattern WORD_PATTERN = Pattern.compile("[a-z0-9]{2,}");
    private static final Set<String> STOP_WORDS = Set.of(
            "about", "above", "after", "again", "against", "all", "also", "among", "and", "any", "are",
            "because", "been", "before", "being", "below", "between", "both", "but", "can", "could",
            "did", "does", "doing", "done", "down", "during", "each", "either", "else", "even", "every",
            "for", "from", "further", "had", "has", "have", "having", "here", "hers", "herself", "him",
            "himself", "his", "how", "however", "into", "its", "itself", "just", "like", "many", "may",
            "might", "more", "most", "much", "must", "neither", "nor", "not", "now", "off", "often",
            "once", "only", "other", "our", "ours", "ourselves", "out", "over", "own", "same", "she",
            "should", "since", "some", "such", "than", "that", "the", "their", "theirs", "them",
            "themselves", "then", "there", "these", "they", "this", "those", "through", "thus", "too",
            "under", "until", "very", "was", "were", "what", "when", "where", "which", "while", "who",
            "whom", "why", "will", "with", "within", "without", "would", "you", "your", "yours");

    private DocumentRetriever() {}

    public record RetrievedSection(int docIndex, String docId, String docName, int order, DocumentSection section) {}

    public record RetrievalPlan(boolean filtered, int totalSections, List<RetrievedSection> selected) {}

    public static RetrievalPlan selectRelevantSections(String query, List<DocumentContext> documents, int charBudget) {
        if (documents == null || documents.isEmpty()) {
            return new RetrievalPlan(false, 0, List.of());
        }

        List<RetrievedSection> all = flattenSections(documents, charBudget);
        int totalChars = all.stream().mapToInt(item -> item.section().content().length()).sum();
        if (totalChars <= charBudget || all.size() <= 1) {
            return new RetrievalPlan(false, all.size(), all);
        }

        List<String> queryTerms = tokenize(query);
        if (queryTerms.isEmpty()) {
            return new RetrievalPlan(true, all.size(), takeWithinBudget(all, charBudget));
        }

        List<List<String>> docsTokens = new ArrayList<>(all.size());
        Map<String, Integer> docFreq = new HashMap<>();
        int totalTokenLen = 0;

        for (RetrievedSection item : all) {
            String combined = (StringUtils.hasText(item.section().title()) ? item.section().title() + " " : "")
                    + item.section().label() + " " + item.section().content();
            List<String> tokens = tokenize(combined);
            docsTokens.add(tokens);
            totalTokenLen += tokens.size();
            for (String unique : new HashSet<>(tokens)) {
                docFreq.merge(unique, 1, Integer::sum);
            }
        }

        double avgDocLen = Math.max(1.0, (double) totalTokenLen / all.size());
        double k1 = 1.5;
        double b = 0.75;
        int n = all.size();
        String normalizedQuery = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);

        List<ScoredSection> scored = new ArrayList<>(all.size());
        for (int i = 0; i < all.size(); i++) {
            List<String> tokens = docsTokens.get(i);
            Map<String, Integer> tf = new HashMap<>();
            for (String token : tokens) {
                tf.merge(token, 1, Integer::sum);
            }

            double score = 0.0;
            for (String qTerm : new HashSet<>(queryTerms)) {
                int freq = tf.getOrDefault(qTerm, 0);
                if (freq == 0) continue;
                int df = docFreq.getOrDefault(qTerm, 0);
                double idf = Math.log(1.0 + (n - df + 0.5) / (df + 0.5));
                double denom = freq + k1 * (1.0 - b + b * (tokens.size() / avgDocLen));
                score += idf * ((freq * (k1 + 1.0)) / denom);
            }

            RetrievedSection item = all.get(i);
            String titleLower = item.section().title() == null ? "" : item.section().title().toLowerCase(Locale.ROOT);
            for (String qTerm : queryTerms) {
                if (titleLower.contains(qTerm)) {
                    score += 0.6;
                }
            }
            if (normalizedQuery.length() >= 8 && item.section().content().toLowerCase(Locale.ROOT).contains(normalizedQuery)) {
                score += 2.5;
            }
            scored.add(new ScoredSection(item, score));
        }

        scored.sort((a, c) -> Double.compare(c.score(), a.score()) != 0
                ? Double.compare(c.score(), a.score())
                : Integer.compare(a.item().order(), c.item().order()));

        List<RetrievedSection> chosen = new ArrayList<>();
        int usedChars = 0;
        for (ScoredSection entry : scored) {
            int len = entry.item().section().content().length();
            if (!chosen.isEmpty() && usedChars + len > charBudget) {
                continue;
            }
            chosen.add(entry.item());
            usedChars += len;
            if (usedChars >= charBudget) {
                break;
            }
        }

        chosen.sort(Comparator.comparingInt(RetrievedSection::docIndex).thenComparingInt(RetrievedSection::order));
        return new RetrievalPlan(true, all.size(), chosen);
    }

    private static List<RetrievedSection> flattenSections(List<DocumentContext> documents, int charBudget) {
        List<RetrievedSection> list = new ArrayList<>();
        int order = 0;
        for (int docIndex = 0; docIndex < documents.size(); docIndex++) {
            DocumentContext doc = documents.get(docIndex);
            String docId = "D" + (docIndex + 1);
            if (doc.sections() != null && !doc.sections().isEmpty()) {
                for (DocumentSection section : doc.sections()) {
                    list.add(new RetrievedSection(docIndex, docId, doc.name(), order++, section));
                }
            } else {
                List<DocumentSection> chunks = chunkPlainContent(doc.content(), charBudget);
                for (DocumentSection chunk : chunks) {
                    list.add(new RetrievedSection(docIndex, docId, doc.name(), order++, chunk));
                }
            }
        }
        return list;
    }

    private static List<DocumentSection> chunkPlainContent(String content, int charBudget) {
        if (content.length() <= charBudget) {
            return List.of(new DocumentSection("s1", "Full document", null, null, null, null, content));
        }
        String[] paragraphs = content.split("\\R\\s*\\R");
        List<DocumentSection> chunks = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        int idx = 1;
        for (String paragraph : paragraphs) {
            String trimmed = paragraph.trim();
            if (trimmed.isEmpty()) continue;
            if (current.length() > 0 && current.length() + trimmed.length() > CHUNK_TARGET_CHARS) {
                chunks.add(new DocumentSection("s" + idx, "Section " + idx, null, null, null, null, current.toString()));
                idx++;
                current.setLength(0);
            }
            if (current.length() > 0) current.append("\n\n");
            current.append(trimmed);
        }
        if (current.length() > 0) {
            chunks.add(new DocumentSection("s" + idx, "Section " + idx, null, null, null, null, current.toString()));
        }
        return chunks.isEmpty()
                ? List.of(new DocumentSection("s1", "Full document", null, null, null, null, content))
                : chunks;
    }

    private static List<RetrievedSection> takeWithinBudget(List<RetrievedSection> all, int charBudget) {
        List<RetrievedSection> chosen = new ArrayList<>();
        int used = 0;
        for (RetrievedSection item : all) {
            int len = item.section().content().length();
            if (!chosen.isEmpty() && used + len > charBudget) break;
            chosen.add(item);
            used += len;
        }
        return chosen;
    }

    private static List<String> tokenize(String text) {
        if (!StringUtils.hasText(text)) return List.of();
        List<String> tokens = new ArrayList<>();
        Matcher matcher = WORD_PATTERN.matcher(text.toLowerCase(Locale.ROOT));
        while (matcher.find()) {
            String word = matcher.group();
            if (!STOP_WORDS.contains(word)) {
                tokens.add(word);
            }
        }
        return tokens;
    }

    private record ScoredSection(RetrievedSection item, double score) {}
}
