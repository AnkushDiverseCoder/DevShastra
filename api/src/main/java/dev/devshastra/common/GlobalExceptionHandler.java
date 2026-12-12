package dev.devshastra.common;

import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import dev.devshastra.common.ApiExceptions.BadRequest;
import dev.devshastra.common.ApiExceptions.Conflict;
import dev.devshastra.common.ApiExceptions.NotFound;
import dev.devshastra.common.ApiExceptions.QualityRuleViolation;
import dev.devshastra.common.ApiExceptions.TooManyRequests;
import dev.devshastra.content.ContentValidationException;

/** Turns exceptions into RFC 9457 problem responses with consistent fields. */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(NotFound.class)
    ProblemDetail notFound(NotFound ex) {
        return problem(HttpStatus.NOT_FOUND, "Not found", ex.getMessage());
    }

    @ExceptionHandler(Conflict.class)
    ProblemDetail conflict(Conflict ex) {
        return problem(HttpStatus.CONFLICT, "Conflict", ex.getMessage());
    }

    @ExceptionHandler(BadRequest.class)
    ProblemDetail badRequest(BadRequest ex) {
        return problem(HttpStatus.BAD_REQUEST, "Bad request", ex.getMessage());
    }

    @ExceptionHandler(ApiExceptions.Locked.class)
    ProblemDetail locked(ApiExceptions.Locked ex) {
        return problem(HttpStatus.FORBIDDEN, "Level locked", ex.getMessage());
    }

    @ExceptionHandler(TooManyRequests.class)
    ProblemDetail tooMany(TooManyRequests ex) {
        return problem(HttpStatus.TOO_MANY_REQUESTS, "Too many requests", ex.getMessage());
    }

    @ExceptionHandler(QualityRuleViolation.class)
    ProblemDetail quality(QualityRuleViolation ex) {
        ProblemDetail pd = problem(HttpStatus.UNPROCESSABLE_CONTENT, "Quality rules not met", ex.getMessage());
        pd.setProperty("issues", ex.issues());
        return pd;
    }

    @ExceptionHandler(ContentValidationException.class)
    ProblemDetail content(ContentValidationException ex) {
        ProblemDetail pd = problem(HttpStatus.UNPROCESSABLE_CONTENT, "Content folder is invalid", ex.getMessage());
        pd.setProperty("issues", ex.errors());
        return pd;
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    ProblemDetail staleVersion(ObjectOptimisticLockingFailureException ex) {
        return problem(HttpStatus.CONFLICT, "Changed by someone else",
                "This item was changed after you opened it. Reload and apply your edit again.");
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail integrity(DataIntegrityViolationException ex) {
        log.warn("Data integrity violation: {}", ex.getMostSpecificCause().getMessage());
        return problem(HttpStatus.CONFLICT, "Conflict",
                "This change conflicts with existing data (for example, the slug is already used).");
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(error.getField(), error.getDefaultMessage());
        }
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "Invalid input", "Some fields are invalid.");
        pd.setProperty("fields", fields);
        return ResponseEntity.badRequest().body(pd);
    }

    private static ProblemDetail problem(HttpStatus status, String title, String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, detail);
        pd.setTitle(title);
        return pd;
    }
}
