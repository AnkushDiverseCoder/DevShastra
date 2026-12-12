#!/usr/bin/env bash
# DevShastra local runner for "{{TITLE}}".
#
#   bash run.sh java    compiles and tests Main.java
#   bash run.sh cpp     compiles and tests solution.cpp
#
# It runs every test in tests/, checks the examples here, and prints one result line. Paste that line on the
# problem page to submit: the site compares your outputs' hashes with the hidden expected outputs.
# Needs bash and perl (macOS, Linux and Git for Windows have both), plus a JDK (17 or later) or g++.
set -u
cd "$(dirname "$0")"

PROBLEM="{{KEY}}"
LIMIT_MS={{TIME_MS}}

case "${1:-}" in
  java) lang=java; src=Main.java; factor=2 ;;
  cpp | c++) lang=cpp; src=solution.cpp; factor=1 ;;
  *)
    echo "Usage: bash run.sh java   (tests Main.java)"
    echo "       bash run.sh cpp    (tests solution.cpp)"
    exit 2
    ;;
esac

command -v perl > /dev/null || { echo "perl is needed to time and check the runs. Install it, or use Git Bash on Windows."; exit 2; }
mkdir -p build
echo "Compiling $src…"
if [ "$lang" = java ]; then
  command -v javac > /dev/null || { echo "javac was not found. Install a JDK (17 or later)."; exit 2; }
  javac -encoding UTF-8 -d build Main.java || { echo; echo "Compile error. Fix it and run again."; exit 1; }
  set -- java -Xss64m -cp build Main
else
  command -v g++ > /dev/null || { echo "g++ was not found. Install GCC (or MinGW-w64 on Windows)."; exit 2; }
  g++ -O2 -std=c++17 -o build/solution solution.cpp || { echo; echo "Compile error. Fix it and run again."; exit 1; }
  set -- ./build/solution
fi

# Java gets twice the time limit, for the JVM's start-up.
exec perl -x "$0" "$PROBLEM" "$lang" "$src" "$((LIMIT_MS * factor))" "$@"

#!perl
use strict;
use warnings;
use Digest::SHA qw(sha256_hex);
use MIME::Base64 qw(encode_base64);
use POSIX qw(:sys_wait_h);
use Time::HiRes qw(time sleep);

my ($problem, $lang, $src, $limit, @cmd) = @ARGV;
my $MAX_OUTPUT = 4 * 1024 * 1024;

sub slurp {
    my ($file) = @_;
    open(my $h, '<:raw', $file) or return '';
    local $/;
    my $data = <$h>;
    close $h;
    return defined $data ? $data : '';
}

# The same normalisation as the site: CRLF to LF, no trailing spaces or tabs, no blank lines at either end.
sub normalize {
    my ($s) = @_;
    $s =~ s/\r\n?/\n/g;
    $s =~ s/[ \t]+$//mg;
    $s =~ s/\A\n+//;
    $s =~ s/\n+\z//;
    return $s;
}

sub json_string {
    my ($s) = @_;
    $s =~ s/(["\\])/\\$1/g;
    $s =~ s/\n/\\n/g;
    $s =~ s/\r/\\r/g;
    $s =~ s/\t/\\t/g;
    $s =~ s/([\x00-\x1f])/sprintf('\\u%04x', ord $1)/ge;
    return "\"$s\"";
}

opendir(my $dir, 'tests') or die "The tests folder is missing.\n";
my @inputs = sort grep { /^\d+\.in$/ } readdir $dir;
closedir $dir;

my (@results, @rows);
my $first_error;
my $time_limits = 0;
for my $file (@inputs) {
    if ($time_limits >= 2) {
        push @rows, sprintf("  test %-3d %-14s", ($file =~ /^(\d+)/)[0] + 0, 'not run');
        next;
    }
    my ($no) = $file =~ /^(\d+)/;
    $no += 0;
    my ($out, $err) = ("build/$no.out", "build/$no.err");
    my $start = time;
    my $pid = fork();
    die "Could not start the program: $!\n" unless defined $pid;
    if ($pid == 0) {
        open(STDIN, '<', "tests/$file") or die $!;
        open(STDOUT, '>', $out) or die $!;
        open(STDERR, '>', $err) or die $!;
        exec(@cmd) or exit 127;
    }
    my ($exit, $timed_out) = (0, 0);
    while (1) {
        my $done = waitpid($pid, WNOHANG);
        if ($done == $pid) { $exit = $?; last; }
        if ((time - $start) * 1000 > $limit + 1000) {
            kill 'KILL', $pid;
            waitpid($pid, 0);
            $timed_out = 1;
            last;
        }
        sleep(0.002);
    }
    my $ms = int((time - $start) * 1000 + 0.5);
    my $status = 'ok';
    if ($timed_out || $ms > $limit) { $status = 'time_limit'; }
    elsif ($exit != 0) { $status = 'runtime_error'; }
    elsif (-s $out > $MAX_OUTPUT) { $status = 'output_limit'; }

    my %r = (test => $no, status => $status, timeMs => $ms);
    my $note = '';
    if ($status eq 'ok') {
        my $got = normalize(slurp($out));
        $r{sha256} = sha256_hex($got);
        my $expected_file = sprintf('tests/%02d.out', $no);
        if (-e $expected_file) {
            $note = $got eq normalize(slurp($expected_file)) ? 'example: matches' : "example: different, compare build/$no.out with $expected_file";
        } else {
            $note = 'checked when you submit';
        }
    } else {
        $first_error = sprintf("Test %d: %s\n%s", $no, $status, substr(slurp($err), 0, 2000)) unless defined $first_error;
    }
    $time_limits++ if $status eq 'time_limit';
    push @results, \%r;
    push @rows, sprintf("  test %-3d %-14s %6d ms   %s", $no, $status, $ms, $note);
}

print "\nResults (time limit ${limit} ms)\n", join("\n", @rows), "\n";
print "\nStopped after two tests ran out of time. Make the solution faster, then run again.\n" if $time_limits >= 2;
print "\n$first_error\n" if defined $first_error;

my $json = sprintf('{"v":1,"problem":%s,"lang":%s,"code":%s,"results":[%s]}',
    json_string($problem), json_string($lang), json_string(slurp($src)),
    join(',', map {
        my $r = $_;
        sprintf('{"test":%d,"status":"%s",%s"timeMs":%d}', $r->{test}, $r->{status},
            (defined $r->{sha256} ? "\"sha256\":\"$r->{sha256}\"," : ''), $r->{timeMs});
    } @results));
my $line = 'DEVSHASTRA1:' . encode_base64($json, '');
open(my $h, '>', 'build/result.txt') or die $!;
print $h "$line\n";
close $h;
print "\nTo submit, paste this line on the problem page (it is also in build/result.txt):\n\n$line\n";
