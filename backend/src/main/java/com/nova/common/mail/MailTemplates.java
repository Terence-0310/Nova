package com.nova.common.mail;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/**
 * Minimal HTML templating for emails: {@code {{name}}} placeholders in classpath files under
 * templates/mail/. Every value is HTML-escaped (a user-chosen full name must not inject markup),
 * and an unknown or missing placeholder is a programming error, not a silent blank.
 */
@Component
public class MailTemplates {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{(\\w+)}}");

    private final Map<String, String> cache = new ConcurrentHashMap<>();

    public String render(String template, Map<String, String> values) {
        String source = cache.computeIfAbsent(template, MailTemplates::load);
        Matcher matcher = PLACEHOLDER.matcher(source);
        StringBuilder out = new StringBuilder(source.length() + 64);
        while (matcher.find()) {
            String key = matcher.group(1);
            String value = values.get(key);
            if (value == null) {
                throw new IllegalArgumentException("Template " + template + " needs a value for {{" + key + "}}");
            }
            matcher.appendReplacement(out, Matcher.quoteReplacement(HtmlUtils.htmlEscape(value, StandardCharsets.UTF_8.name())));
        }
        matcher.appendTail(out);
        return out.toString();
    }

    private static String load(String template) {
        ClassPathResource resource = new ClassPathResource("templates/mail/" + template + ".html");
        try (InputStream in = resource.getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new UncheckedIOException("Missing mail template " + template, ex);
        }
    }
}
