<?php

/**
 * NotationTest.php — tests the notation types' formats (DOMAIN-MODEL §2).
 *
 * Why: Key, SemVer, Uuid and ReleaseId appear in several objects (HealthCheck.name, LogEntry.id
 * and .channel, HealthStatus.release, ClientErrorReport.appVersion later). One place checks each format,
 * so every object rejects the same values the contract schemas reject.
 *
 * How it connects: tests src/Model/Notation.php; the patterns are copied from
 * key.schema.json, sem-ver.schema.json, uuid.schema.json and release-id.schema.json, and
 * these cases mirror their fixtures.
 */

declare(strict_types=1);

namespace ChapelCore\Core\Tests\Model;

use ChapelCore\Core\Model\Notation;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class NotationTest extends TestCase
{
    /** @return iterable<string, array{string}> */
    public static function validKeys(): iterable
    {
        yield 'one word' => ['database'];
        yield 'dotted' => ['php.extensions'];
        yield 'underscore and digit' => ['diagnostics.client_2'];
    }

    /** @return iterable<string, array{string}> */
    public static function invalidKeys(): iterable
    {
        yield 'empty' => [''];
        yield 'uppercase' => ['Database'];
        yield 'hyphen' => ['php-version'];
        yield 'starts with a digit' => ['2fa'];
        yield 'empty segment' => ['php..version'];
        yield 'trailing dot' => ['php.'];
        yield 'trailing newline' => ["database\n"];
    }

    /** @return iterable<string, array{string}> */
    public static function validSemVers(): iterable
    {
        yield 'release' => ['1.0.0'];
        yield 'zero major' => ['0.4.0'];
        yield 'pre-release' => ['1.1.0-rc.1'];
        yield 'build metadata' => ['1.0.0+20261023'];
    }

    /** @return iterable<string, array{string}> */
    public static function invalidSemVers(): iterable
    {
        yield 'empty' => [''];
        yield 'two parts' => ['1.0'];
        yield 'leading zero' => ['01.0.0'];
        yield 'v prefix' => ['v1.0.0'];
        yield 'empty pre-release' => ['1.0.0-'];
    }

    /** @return iterable<string, array{string}> */
    public static function invalidUuids(): iterable
    {
        yield 'empty' => [''];
        yield 'uppercase' => ['0199E5A2-7C3B-7D4E-9F1A-2B3C4D5E6F70'];
        yield 'no hyphens' => ['0199e5a27c3b7d4e9f1a2b3c4d5e6f70'];
        yield 'braces' => ['{0199e5a2-7c3b-7d4e-9f1a-2b3c4d5e6f70}'];
        yield 'trailing newline' => ["0199e5a2-7c3b-7d4e-9f1a-2b3c4d5e6f70\n"];
    }

    /** @return iterable<string, array{string}> */
    public static function validReleaseIds(): iterable
    {
        yield 'a deploy' => ['20261210T181500Z-a32ece2f1c3b'];
        yield 'dots, underscores, hyphens' => ['build_7.2-rc.1'];
        yield 'one character' => ['x'];
        yield '64 characters' => [str_repeat('a', 64)];
    }

    /** @return iterable<string, array{string}> */
    public static function invalidReleaseIds(): iterable
    {
        yield 'empty' => [''];
        yield '65 characters' => [str_repeat('a', 65)];
        yield 'slash' => ['20261210/a32ece2f1c3b'];
        yield 'backslash' => ['releases\\1'];
        yield 'space' => ['build 7'];
        yield 'non-ASCII' => ['relé-1'];
        yield 'trailing newline' => ["local-1\n"];
    }

    #[DataProvider('validKeys')]
    public function testAcceptsAKey(string $value): void
    {
        self::assertSame($value, Notation::key($value, 'name'));
    }

    #[DataProvider('invalidKeys')]
    public function testRejectsAnInvalidKey(string $value): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('name');
        Notation::key($value, 'name');
    }

    #[DataProvider('validSemVers')]
    public function testAcceptsASemVer(string $value): void
    {
        self::assertSame($value, Notation::semVer($value, 'version'));
    }

    #[DataProvider('invalidSemVers')]
    public function testRejectsAnInvalidSemVer(string $value): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('version');
        Notation::semVer($value, 'version');
    }

    #[DataProvider('validReleaseIds')]
    public function testAcceptsAReleaseId(string $value): void
    {
        self::assertSame($value, Notation::releaseId($value, 'release'));
    }

    #[DataProvider('invalidReleaseIds')]
    public function testRejectsAnInvalidReleaseId(string $value): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('release');
        Notation::releaseId($value, 'release');
    }

    public function testAcceptsAUuid(): void
    {
        self::assertSame('0199e5a2-7c3b-7d4e-9f1a-2b3c4d5e6f70', Notation::uuid('0199e5a2-7c3b-7d4e-9f1a-2b3c4d5e6f70', 'id'));
    }

    #[DataProvider('invalidUuids')]
    public function testRejectsAnInvalidUuid(string $value): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('id');
        Notation::uuid($value, 'id');
    }

    public function testAcceptsTextThatIsNotEmpty(): void
    {
        self::assertSame('laravel', Notation::text('laravel', 'backend'));
    }

    public function testRejectsEmptyText(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('backend');
        Notation::text('', 'backend');
    }
}
