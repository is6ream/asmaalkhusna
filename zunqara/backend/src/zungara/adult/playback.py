from zungara.application import Rejection


MAX_SPAN_MS = 15_000


def merged_ranges(ranges, segment):
    merged = []
    for start, end in sorted([*ranges, list(segment)]):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


def coverage(ranges):
    return sum(end - start for start, end in ranges)


def validate_playback(duration, position, segment):
    if position > duration:
        raise Rejection(422, "invalid_audio_position", "Position is outside this recording")
    if segment is not None:
        start, end = segment
        if not 0 <= start < end <= duration or end - start > MAX_SPAN_MS:
            raise Rejection(422, "invalid_audio_range", "Send one playback interval of at most 15 seconds")
