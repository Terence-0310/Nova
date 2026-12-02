package com.nova.common.mail;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.core.task.TaskExecutor;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
class MailConfig {

    static final String MAIL_EXECUTOR = "mailExecutor";

    @Bean
    EmailGateway emailGateway(MailProperties properties, ObjectProvider<JavaMailSender> sender) {
        return switch (properties.transport()) {
            case SMTP -> new SmtpEmailGateway(sender.getObject(), properties);
            case LOG -> new LoggingEmailGateway();
        };
    }

    /**
     * Small dedicated pool: SMTP latency (Gmail ≈ 1–3 s) stays off request threads. With
     * nova.mail.async=false (tests) mail is sent on the calling thread, so results are deterministic.
     */
    @Bean(MAIL_EXECUTOR)
    TaskExecutor mailExecutor(MailProperties properties) {
        if (!properties.async()) {
            return new SyncTaskExecutor();
        }
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setThreadNamePrefix("mail-");
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(500);
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(10);
        executor.initialize();
        return executor;
    }
}
