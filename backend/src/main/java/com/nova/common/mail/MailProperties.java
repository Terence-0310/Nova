package com.nova.common.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** {@code nova.mail.*}. SMTP connection settings themselves are Spring's {@code spring.mail.*}. */
@Validated
@ConfigurationProperties("nova.mail")
public record MailProperties(@NotNull Transport transport, @NotBlank @Email String fromAddress,
                             @NotBlank String fromName, boolean async) {

    public enum Transport {
        /** Send through spring.mail.* (Mailpit locally, a real SMTP server elsewhere). */
        SMTP,
        /** Write the message to the application log instead of sending it. */
        LOG
    }
}
