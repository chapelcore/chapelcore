<?php

/**
 * ReleaseReaderTest.php — tests reading the RELEASE file.
 *
 * Why: a deploy tells the release it just switched to from the one it replaces by the id
 * /health reports, and that id comes from this file (DOMAIN-MODEL §4). No file means the
 * API runs from a working copy, which is normal and gives null; a file with a bad id must
 * stop with a message that names the file, never show a wrong or half-read id.
 *
 * How it connects: tests src/Version/ReleaseReader.php against temporary files. Laravel
 * builds the reader with the RELEASE path next to version.json and gives the result to
 * HealthService.
 */

declare(strict_types=1);

namespace ChapelCore\Core\Tests\Version;

use ChapelCore\Core\Version\ReleaseReader;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

final class ReleaseReaderTest extends TestCase
{
    private string $file = '';

    /** @return iterable<string, array{string}> */
    public static function badContents(): iterable
    {
        yield '65 characters' => [str_repeat('a', 65)];
        yield 'a slash' => ['releases/20261210'];
        yield 'a space inside' => ['build 7'];
        yield 'two lines' => ["20261210T181500Z-a32ece2f1c3b\nsecond"];
        yield 'not ASCII' => ['relé-1'];
        yield 'a file over 256 bytes, though its text is a valid id' => [str_repeat(' ', 300) . 'local-1'];
    }

    protected function setUp(): void
    {
        $this->file = sys_get_temp_dir() . '/chapelcore-release-' . bin2hex(random_bytes(4));
    }

    protected function tearDown(): void
    {
        if (is_dir($this->file)) {
            rmdir($this->file);
        } elseif (is_file($this->file)) {
            chmod($this->file, 0o600);
            unlink($this->file);
        }
    }

    public function testReadsTheId(): void
    {
        file_put_contents($this->file, '20261210T181500Z-a32ece2f1c3b');

        self::assertSame('20261210T181500Z-a32ece2f1c3b', (new ReleaseReader($this->file))->read());
    }

    public function testTrimsTheTrailingNewline(): void
    {
        file_put_contents($this->file, "local-1\n");

        self::assertSame('local-1', (new ReleaseReader($this->file))->read());
    }

    public function testTrimsWhitespaceAroundTheId(): void
    {
        file_put_contents($this->file, " \tlocal-1 \r\n");

        self::assertSame('local-1', (new ReleaseReader($this->file))->read());
    }

    public function testAMissingFileIsNull(): void
    {
        self::assertNull((new ReleaseReader($this->file))->read());
    }

    public function testAnEmptyFileIsNull(): void
    {
        file_put_contents($this->file, '');

        self::assertNull((new ReleaseReader($this->file))->read());
    }

    public function testAFileWithOnlyWhitespaceIsNull(): void
    {
        file_put_contents($this->file, "\n");

        self::assertNull((new ReleaseReader($this->file))->read());
    }

    #[DataProvider('badContents')]
    public function testAnIdThatIsNotAReleaseIdNamesThePath(string $contents): void
    {
        file_put_contents($this->file, $contents);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage($this->file);
        (new ReleaseReader($this->file))->read();
    }

    public function testAFolderInsteadOfAFileNamesThePath(): void
    {
        mkdir($this->file);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage($this->file);
        (new ReleaseReader($this->file))->read();
    }

    public function testAFileThatCannotBeReadNamesThePath(): void
    {
        file_put_contents($this->file, 'local-1');
        chmod($this->file, 0o000);
        if (is_readable($this->file)) {
            self::markTestSkipped('this user can read any file (root), so the file cannot be made unreadable');
        }

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage($this->file);
        (new ReleaseReader($this->file))->read();
    }
}
