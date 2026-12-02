package com.nova.identity.application;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.Map;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.nova.common.mail.EmailMessage;
import com.nova.common.mail.MailDispatcher;
import com.nova.common.mail.MailTemplates;

/** Turns a committed {@link VerificationCodeIssued} into an email. Rolled-back work sends nothing. */
@Component
class VerificationEmailSender {

    static final String SUBJECT = "Mã xác thực email Nova";

    private final MailTemplates templates;
    private final MailDispatcher mail;
    private final Clock clock;

    VerificationEmailSender(MailTemplates templates, MailDispatcher mail, Clock clock) {
        this.templates = templates;
        this.mail = mail;
        this.clock = clock;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void on(VerificationCodeIssued event) {
        String minutes = String.valueOf(event.validFor().toMinutes());
        String html = templates.render("email-verification", Map.of(
                "name", event.fullName(),
                "code", event.code(),
                "minutes", minutes,
                "year", String.valueOf(clock.instant().atZone(ZoneOffset.UTC).getYear())));
        String text = """
                Chào %s,

                Mã xác thực email Nova của bạn là: %s

                Mã có hiệu lực trong %s phút và chỉ dùng được một lần.
                Nova không bao giờ hỏi mã này qua điện thoại hay tin nhắn.
                Nếu bạn không đăng ký tài khoản, hãy bỏ qua email này.
                """.formatted(event.fullName(), event.code(), minutes);
        mail.dispatch(new EmailMessage(event.email(), SUBJECT, text, html));
    }
}
