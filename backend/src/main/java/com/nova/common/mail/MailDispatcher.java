package com.nova.common.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.stereotype.Component;

/**
 * The only way the application sends email. Delivery is best-effort: it runs on the mail executor
 * and a failure is logged, never propagated — an SMTP outage must not fail a registration that has
 * already been committed. Callers dispatch only after their transaction commits
 * (see {@code @TransactionalEventListener}), so no email is sent for rolled-back work.
 */
@Component
public class MailDispatcher {

    private static final Logger log = LoggerFactory.getLogger(MailDispatcher.class);

    private final EmailGateway gateway;
    private final TaskExecutor executor;

    MailDispatcher(EmailGateway gateway, @Qualifier(MailConfig.MAIL_EXECUTOR) TaskExecutor executor) {
        this.gateway = gateway;
        this.executor = executor;
    }

    public void dispatch(EmailMessage message) {
        executor.execute(() -> {
            try {
                gateway.send(message);
                log.info("Email \"{}\" sent to {}", message.subject(), mask(message.to()));
            } catch (RuntimeException ex) {
                log.error("Email \"{}\" to {} could not be sent", message.subject(), mask(message.to()), ex);
            }
        });
    }

    /** a***@example.com — enough to debug, without writing full addresses to the log. */
    public static String mask(String email) {
        int at = email.indexOf('@');
        if (at <= 0) {
            return "***";
        }
        return email.charAt(0) + "***" + email.substring(at);
    }
}
