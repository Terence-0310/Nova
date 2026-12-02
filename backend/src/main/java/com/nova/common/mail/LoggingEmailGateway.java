package com.nova.common.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * nova.mail.transport=log: no SMTP server at all. The text body is logged so flows such as
 * email verification still work on a bare machine. Development only — the body can contain codes.
 */
class LoggingEmailGateway implements EmailGateway {

    private static final Logger log = LoggerFactory.getLogger(LoggingEmailGateway.class);

    LoggingEmailGateway() {
        log.warn("nova.mail.transport=log: emails are written to the log, not sent. Never use this in production.");
    }

    @Override
    public void send(EmailMessage message) {
        log.info("[mail:log] to={} subject=\"{}\"\n{}", message.to(), message.subject(), message.text());
    }
}
