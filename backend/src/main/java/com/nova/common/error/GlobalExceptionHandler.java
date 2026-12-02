package com.nova.common.error;

import java.net.URI;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Turns every failure into one RFC 9457 problem body:
 * <pre>
 * { "type": "about:blank", "title": "Conflict", "status": 409, "detail": "Email đã được sử dụng",
 *   "instance": "/api/v1/auth/register", "code": "EMAIL_ALREADY_USED", "timestamp": "...",
 *   "errors": [ { "field": "email", "message": "..." } ] }
 * </pre>
 * Spring MVC's own exceptions (bad JSON, 404, 405, 415…) are handled by the parent class and
 * enriched with {@code code}/{@code timestamp} in {@link #handleExceptionInternal}.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** Error property that is also sent as the standard Retry-After header (429 responses). */
    public static final String RETRY_AFTER_SECONDS = "retryAfterSeconds";

    private final DatabaseErrorTranslator databaseErrors;

    public GlobalExceptionHandler(DatabaseErrorTranslator databaseErrors) {
        this.databaseErrors = databaseErrors;
    }

    public record FieldViolation(String field, String message) {
    }

    @ExceptionHandler(BusinessException.class)
    ResponseEntity<ProblemDetail> handleBusiness(BusinessException ex, HttpServletRequest request) {
        ProblemDetail body = problem(ex.errorCode(), ex.getMessage(), request);
        ex.properties().forEach(body::setProperty);
        if (ex.properties().get(RETRY_AFTER_SECONDS) instanceof Number seconds) {
            return ResponseEntity.status(body.getStatus())
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(seconds.longValue()))
                    .body(body);
        }
        return respond(body);
    }

    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ProblemDetail> handleAuthentication(AuthenticationException ex, HttpServletRequest request) {
        return respond(problem(ErrorCode.UNAUTHORIZED, ErrorCode.UNAUTHORIZED.defaultMessage(), request));
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ProblemDetail> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        return respond(problem(ErrorCode.FORBIDDEN, ErrorCode.FORBIDDEN.defaultMessage(), request));
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ProblemDetail> handleOptimisticLock(OptimisticLockingFailureException ex, HttpServletRequest request) {
        return respond(problem(ErrorCode.CONCURRENT_MODIFICATION, ErrorCode.CONCURRENT_MODIFICATION.defaultMessage(), request));
    }

    /** A database rule fired: map SQLSTATE + constraint to a precise code (backend-handoff §15). */
    @ExceptionHandler(DataAccessException.class)
    ResponseEntity<ProblemDetail> handleDataAccess(DataAccessException ex, HttpServletRequest request) {
        return databaseErrors.translate(ex)
                .map(error -> {
                    log.info("Database rule rejected request {} {}: sqlState={} constraint={}",
                            request.getMethod(), request.getRequestURI(), error.sqlState(), error.constraint());
                    return respond(problem(error.code(), error.code().defaultMessage(), request));
                })
                .orElseGet(() -> handleUnexpected(ex, request));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> handleUnexpected(Exception ex, HttpServletRequest request) {
        log.error("Unhandled error on {} {}", request.getMethod(), request.getRequestURI(), ex);
        return respond(problem(ErrorCode.INTERNAL_ERROR, ErrorCode.INTERNAL_ERROR.defaultMessage(), request));
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<FieldViolation> violations = ex.getBindingResult().getFieldErrors().stream()
                .map(error -> new FieldViolation(error.getField(), message(error)))
                .sorted(Comparator.comparing(FieldViolation::field).thenComparing(FieldViolation::message))
                .toList();
        ProblemDetail body = problem(ErrorCode.VALIDATION_FAILED, ErrorCode.VALIDATION_FAILED.defaultMessage(),
                ((ServletWebRequest) request).getRequest());
        body.setProperty("errors", violations);
        return ResponseEntity.status(body.getStatus()).body(body);
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
            HttpStatusCode statusCode, WebRequest request) {
        // Some MVC exceptions (e.g. NoResourceFoundException) arrive with body == null; their problem
        // body is on the exception itself. Resolve it here so every response gets a code.
        Object resolved = body == null && ex instanceof ErrorResponse errorResponse ? errorResponse.getBody() : body;
        if (resolved instanceof ProblemDetail problem && !hasCode(problem)) {
            ErrorCode code = codeForStatus(statusCode.value());
            problem.setDetail(code.defaultMessage());   // never echo framework/internal messages to clients
            problem.setInstance(URI.create(((ServletWebRequest) request).getRequest().getRequestURI()));
            problem.setProperty("code", code.name());
            problem.setProperty("timestamp", Instant.now());
        }
        return super.handleExceptionInternal(ex, resolved, headers, statusCode, request);
    }

    private static boolean hasCode(ProblemDetail problem) {
        return problem.getProperties() != null && problem.getProperties().containsKey("code");
    }

    private static ErrorCode codeForStatus(int status) {
        return switch (status) {
            case 400 -> ErrorCode.MALFORMED_REQUEST;
            case 401 -> ErrorCode.UNAUTHORIZED;
            case 403 -> ErrorCode.FORBIDDEN;
            case 404 -> ErrorCode.NOT_FOUND;
            case 405 -> ErrorCode.METHOD_NOT_ALLOWED;
            case 415 -> ErrorCode.UNSUPPORTED_MEDIA_TYPE;
            case 503 -> ErrorCode.RETRY_LATER;
            default -> status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.MALFORMED_REQUEST;
        };
    }

    private static String message(FieldError error) {
        return error.getDefaultMessage() == null ? "không hợp lệ" : error.getDefaultMessage();
    }

    static ProblemDetail problem(ErrorCode code, String detail, HttpServletRequest request) {
        ProblemDetail body = ProblemDetail.forStatusAndDetail(code.status(), detail);
        body.setInstance(URI.create(request.getRequestURI()));
        body.setProperty("code", code.name());
        body.setProperty("timestamp", Instant.now());
        return body;
    }

    private static ResponseEntity<ProblemDetail> respond(ProblemDetail body) {
        return ResponseEntity.status(body.getStatus()).body(body);
    }
}
