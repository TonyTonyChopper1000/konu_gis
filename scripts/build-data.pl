#!/usr/bin/perl
# Turns the whole-state parcel CSV into the small static files the map loads.
#
#   perl scripts/build-data.pl /path/to/parcels_wkt.csv
#
# Input columns: WKT, State, District, Mandal, Village, Survey_No
# Output, under public/data/:
#   index.json           districts > mandals > villages, with parcel counts and extents
#   v/<group>/<id>.json  one file per village: every parcel's survey number and outline
#
# Outlines are stored compactly: coordinates as whole numbers (degrees x 1,000,000,
# about 11 cm), each point written as the difference from the previous one, and the
# closing point of every ring left out. src/lib/data.js turns them back into shapes.
#
# Needs only perl. Takes a few minutes and about 1 GB of temporary disk space.

use strict;
use warnings;
use File::Path qw(make_path remove_tree);
use POSIX qw(floor);

my $SCALE = 1_000_000;
my $BUCKETS = 200;       # temporary files used to group parcels by village
my $GROUP = 500;         # village files per folder

my $csv = shift or die "Usage: perl scripts/build-data.pl /path/to/parcels_wkt.csv\n";
my $out = "public/data";
my $tmp = "$out/.tmp";
remove_tree($out);
make_path($tmp, "$out/v");

# ---- pass 1: read the CSV, encode each outline, sort parcels into buckets -----------

open(my $in, "<:encoding(UTF-8)", $csv) or die "Cannot read $csv: $!\n";
my @bucket;
for my $b (0 .. $BUCKETS - 1) {
    open($bucket[$b], ">:encoding(UTF-8)", "$tmp/$b.txt") or die "Cannot write in $tmp: $!\n";
}

my (%seen, @village);    # "district\tmandal\tvillage" -> provisional number; number -> info
my ($rows, $no_outline, $bad) = (0, 0, 0);
<$in>;                   # header
while (my $line = <$in>) {
    $line =~ /^"(MULTIPOLYGON \(\(\(.*\)\)\)|)","[^"]*","([^"]*)","([^"]*)","([^"]*)","([^"]*)"$/
        or do { $bad++; next };
    my ($wkt, $district, $mandal, $name, $survey) = ($1, $2, $3, $4, $5);
    $rows++;
    if ($wkt eq "") { $no_outline++; next }

    my $key = "$district\t$mandal\t$name";
    my $v = $seen{$key} //= do {
        push @village, { d => $district, m => $mandal, n => $name, c => 0,
                         box => [ 9e9, 9e9, -9e9, -9e9 ] };
        $#village;
    };
    my $info = $village[$v];

    my @polygons;
    for my $polygon (split /\)\),\(\(/, substr($wkt, 16, -3)) {
        my @rings;
        for my $ring (split /\),\(/, $polygon) {
            my ($px, $py, @flat, $fx, $fy);
            my $count = 0;
            for my $point (split /,/, $ring) {
                my ($lon, $lat) = split / /, $point;
                my ($x, $y) = (floor($lon * $SCALE + 0.5), floor($lat * $SCALE + 0.5));
                next if defined $px && $x == $px && $y == $py;    # repeated point
                if (defined $px) { push @flat, $x - $px, $y - $py } else { push @flat, $x, $y; ($fx, $fy) = ($x, $y) }
                ($px, $py) = ($x, $y);
                $count++;
                my $box = $info->{box};
                $box->[0] = $x if $x < $box->[0];
                $box->[1] = $y if $y < $box->[1];
                $box->[2] = $x if $x > $box->[2];
                $box->[3] = $y if $y > $box->[3];
            }
            # Leave out the closing point (same as the first); the app adds it back.
            if ($count > 1 && $px == $fx && $py == $fy) { splice(@flat, -2); $count-- }
            if ($count >= 3) { push @rings, join(",", @flat) }
            elsif (!@rings)  { last }                              # outer ring too small
        }
        push @polygons, join(";", @rings) if @rings;
    }
    if (!@polygons) { $no_outline++; next }

    $info->{c}++;
    $survey =~ s/[\t\r\n]/ /g;
    print { $bucket[ $v % $BUCKETS ] } join("\t", $v, $survey, join("|", @polygons)), "\n";
    print STDERR "  read $rows parcels\n" if $rows % 500_000 == 0;
}
close $in;
close $_ for @bucket;
print STDERR "Read $rows parcels in ", scalar(@village), " villages ($no_outline without an outline, $bad unreadable rows)\n";

# ---- final village numbers, in district > mandal > village order --------------------

my @order = sort {
    lc $village[$a]{d} cmp lc $village[$b]{d} or lc $village[$a]{m} cmp lc $village[$b]{m}
        or lc $village[$a]{n} cmp lc $village[$b]{n}
} grep { $village[$_]{c} > 0 } 0 .. $#village;
my @final;    # provisional number -> final id
$final[ $order[$_] ] = $_ for 0 .. $#order;

# ---- pass 2: one bucket at a time, write each village's file ------------------------

my $written = 0;
for my $b (0 .. $BUCKETS - 1) {
    open(my $fh, "<:encoding(UTF-8)", "$tmp/$b.txt") or die "Cannot read $tmp/$b.txt: $!\n";
    my %parcels;    # provisional number -> list of JSON parcel entries
    while (my $line = <$fh>) {
        chomp $line;
        my ($v, $survey, $geometry) = split /\t/, $line, 3;
        my $shape = join ",", map {
            "[" . join(",", map { "[$_]" } split /;/, $_) . "]"
        } split /\|/, $geometry;
        push @{ $parcels{$v} }, "[" . json_string($survey) . ",[$shape]]";
    }
    close $fh;
    unlink "$tmp/$b.txt";

    for my $v (keys %parcels) {
        my $id = $final[$v];
        my $dir = "$out/v/" . int($id / $GROUP);
        make_path($dir);
        open(my $file, ">:encoding(UTF-8)", "$dir/$id.json") or die "Cannot write $dir/$id.json: $!\n";
        print $file '{"p":[', join(",", @{ $parcels{$v} }), "]}\n";
        close $file;
        $written++;
    }
}
rmdir $tmp;

# ---- index.json ----------------------------------------------------------------------

my (@districts, %district, %mandal, $total);
for my $id (0 .. $#order) {
    my $info = $village[ $order[$id] ];
    $total += $info->{c};
    my $d = $district{ $info->{d} } //= do {
        push @districts, { n => $info->{d}, c => 0, box => [ 9e9, 9e9, -9e9, -9e9 ], mandals => [] };
        $districts[-1];
    };
    my $m = $mandal{"$info->{d}\t$info->{m}"} //= do {
        push @{ $d->{mandals} }, { n => $info->{m}, c => 0, box => [ 9e9, 9e9, -9e9, -9e9 ], villages => [] };
        $d->{mandals}[-1];
    };
    push @{ $m->{villages} }, { i => $id, n => $info->{n}, c => $info->{c}, box => $info->{box} };
    for my $level ($d, $m) {
        $level->{c} += $info->{c};
        grow($level->{box}, $info->{box});
    }
}

open(my $index, ">:encoding(UTF-8)", "$out/index.json") or die "Cannot write $out/index.json: $!\n";
print $index '{"state":"Telangana","source":"TGRAC Bhunaksha parcel map","parcels":', $total,
    ',"villages":', scalar(@order), ',"noOutline":', $no_outline, ',"group":', $GROUP,
    ',"districts":[', join(",", map {
        my $d = $_;
        '{"n":' . json_string($d->{n}) . ',"c":' . $d->{c} . ',"b":' . box($d->{box}) . ',"m":[' . join(",", map {
            my $m = $_;
            '{"n":' . json_string($m->{n}) . ',"c":' . $m->{c} . ',"b":' . box($m->{box}) . ',"v":[' . join(",", map {
                '{"i":' . $_->{i} . ',"n":' . json_string($_->{n}) . ',"c":' . $_->{c} . ',"b":' . box($_->{box}) . '}'
            } @{ $m->{villages} }) . ']}'
        } @{ $d->{mandals} }) . ']}'
    } @districts), "]}\n";
close $index;

print STDERR "Wrote $written village files and index.json: $total parcels, ",
    scalar(@districts), " districts, ", scalar(keys %mandal), " mandals\n";


sub grow {
    my ($box, $other) = @_;
    $box->[0] = $other->[0] if $other->[0] < $box->[0];
    $box->[1] = $other->[1] if $other->[1] < $box->[1];
    $box->[2] = $other->[2] if $other->[2] > $box->[2];
    $box->[3] = $other->[3] if $other->[3] > $box->[3];
}

# Extent as [west, south, east, north] in degrees.
sub box {
    my ($box) = @_;
    return "[" . join(",", map { sprintf("%.5f", $_ / $SCALE) + 0 } @$box) . "]";
}

sub json_string {
    my ($text) = @_;
    $text =~ s/([\\"])/\\$1/g;
    $text =~ s/[\x00-\x1f]/ /g;
    return qq("$text");
}
