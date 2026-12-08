<?php

/**
 * database.php — fixes the MariaDB connection to utf8mb4.
 *
 * Why: CLAUDE.md security rules: utf8mb4 everywhere. The host's default is latin1 (and its
 * default engine MyISAM, so the engine is fixed to InnoDB here too), and
 * Laravel's own connection takes its character set from DB_CHARSET, so one wrong line
 * in .env would mangle names and emoji. Here the charset and collation are fixed, and
 * query values are kept out of error messages (AppServiceProvider does the same for every
 * other connection); everything else matches Laravel's default mariadb connection.
 *
 * How it connects: Laravel merges this file with its own config/database.php connection
 * by connection, so this whole connection replaces the default one.
 * DatabaseConnectionTest checks it; the doctor (checkpoint 5) checks the database's and
 * tables' own character sets.
 */

declare(strict_types=1);

use Pdo\Mysql;

return [
    'connections' => [
        'mariadb' => [
            'driver' => 'mariadb',
            'url' => env('DB_URL'),
            'host' => env('DB_HOST', '127.0.0.1'),
            'port' => env('DB_PORT', '3306'),
            'database' => env('DB_DATABASE', 'laravel'),
            'username' => env('DB_USERNAME', 'root'),
            'password' => env('DB_PASSWORD', ''),
            'unix_socket' => env('DB_SOCKET', ''),
            'charset' => 'utf8mb4',
            'collation' => 'utf8mb4_unicode_ci',
            'prefix' => '',
            'prefix_indexes' => true,
            // a failed query's message shows `?` in place of each value, never the value: values
            // can be prayer text or personal data, and the message is logged (CLAUDE.md, Logging)
            'mask_bindings_in_exception_messages' => true,
            'strict' => true,
            // fixed, not the server's default: the host's default is MyISAM, whose 1,000-byte key
            // limit is too small for a `varchar(255)` key in utf8mb4 (the cache table's primary key)
            'engine' => 'InnoDB',
            'options' => extension_loaded('pdo_mysql') ? array_filter([
                Mysql::ATTR_SSL_CA => env('MYSQL_ATTR_SSL_CA'),
            ]) : [],
        ],
    ],
];
