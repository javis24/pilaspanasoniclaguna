-- La tienda existente ya tiene las tablas users y orders.
-- Estas tablas también son compatibles con las del punto de venta anterior.
CREATE TABLE IF NOT EXISTS pos_customers (
    id INT NOT NULL AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(15) NOT NULL,
    email VARCHAR(254) NULL,
    address TEXT NULL,
    userId INT NULL,
    createdAt DATETIME NOT NULL,
    updatedAt DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY pos_customers_phone_uq (phone),
    UNIQUE KEY pos_customers_user_uq (userId),
    CONSTRAINT pos_customers_user_fk FOREIGN KEY (userId) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pos_visit_orders (
    requestId CHAR(36) NOT NULL,
    orderId INT NOT NULL,
    customerId INT NOT NULL,
    sellerId INT NOT NULL,
    notes TEXT NULL,
    createdAt DATETIME NOT NULL,
    updatedAt DATETIME NOT NULL,
    PRIMARY KEY (requestId),
    UNIQUE KEY pos_visit_orders_order_uq (orderId),
    KEY pos_visit_orders_customer_idx (customerId),
    KEY pos_visit_orders_seller_idx (sellerId),
    CONSTRAINT pos_visit_orders_order_fk FOREIGN KEY (orderId) REFERENCES orders (id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT pos_visit_orders_customer_fk FOREIGN KEY (customerId) REFERENCES pos_customers (id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT pos_visit_orders_seller_fk FOREIGN KEY (sellerId) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
