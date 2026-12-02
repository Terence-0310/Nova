package com.nova.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;

import org.junit.jupiter.api.Test;

import com.nova.common.mail.MailDispatcher;
import com.nova.common.mail.MailTemplates;

class MailTemplatesTest {

    private final MailTemplates templates = new MailTemplates();

    @Test
    void fillsEveryPlaceholderAndKeepsVietnameseReadable() {
        String html = templates.render("email-verification",
                Map.of("name", "Nguyễn Hoài An", "code", "042317", "minutes", "15", "year", "2026"));

        assertThat(html).contains("Chào Nguyễn Hoài An,").contains("042317").contains("15 phút").contains("2026")
                .doesNotContain("{{");
    }

    @Test
    void escapesMarkupInValues() {
        String html = templates.render("email-verification",
                Map.of("name", "<script>x</script> & \"q\"", "code", "1", "minutes", "1", "year", "1"));

        assertThat(html).doesNotContain("<script>").contains("&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot;");
    }

    @Test
    void missingValueIsAnError() {
        assertThatThrownBy(() -> templates.render("email-verification", Map.of("name", "A")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("{{code}}");
    }

    @Test
    void masksEmailsForLogs() {
        assertThat(MailDispatcher.mask("an.nguyen@example.com")).isEqualTo("a***@example.com");
        assertThat(MailDispatcher.mask("broken")).isEqualTo("***");
    }
}
