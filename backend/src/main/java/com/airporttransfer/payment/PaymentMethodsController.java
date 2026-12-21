package com.airporttransfer.payment;

import com.airporttransfer.booking.PaymentMethod;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Tells the web app which payment methods can be chosen right now (card only once a provider is configured). */
@RestController
@RequestMapping("/api/public")
public class PaymentMethodsController {

    private final PaymentService payments;

    public PaymentMethodsController(PaymentService payments) {
        this.payments = payments;
    }

    @GetMapping("/payment-methods")
    public List<PaymentMethod> methods() {
        return payments.availableMethods();
    }
}
