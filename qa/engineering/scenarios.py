"""Harmless input fixtures, including boundary and malformed examples."""
from contract import BASE, SAMPLE, decode, encoded, normalize


def valid_inputs():
    yield "fieldwork", decode(SAMPLE.read_bytes())
    for path in sorted((BASE / "fixtures/valid").glob("*.json")):
        yield path.stem, decode(path.read_bytes())


def invalid_inputs():
    for path in sorted((BASE / "fixtures/invalid").glob("*.json")):
        yield path.stem, path.read_bytes()
    # Use explicit defaults so a generator that accepts only normalized input
    # cannot pass all rejection tests merely by rejecting missing defaults.
    valid = dict(valid_inputs())
    sample = normalize(valid["fieldwork"])
    first = sample["services"][0]
    edge = sample["events"][0]
    large = normalize(valid["forty"])
    yield "bad-json", b'{"schema":'
    yield "not-an-object", b'[]'
    for name, change in (
        ("schema-version", {"schema": "studio.project/v2"}),
        ("extra-field", {"extra": "unused"}),
        ("targets-empty", {"targets": []}),
        ("targets-repeated", {"targets": ["linux", "linux"]}),
        ("targets-overflow", {"targets": large["targets"] + ["extra"]}),
        ("targets-map", {"targets": {"0": "linux"}}),
        ("services-empty", {"services": []}),
        ("duplicate-service", {"services": sample["services"] + [first]}),
        ("services-overflow", {"services": large["services"] + [first], "events": []}),
        ("events-map", {"events": {}}),
        ("events-overflow", {"events": large["events"] + [dict(large["events"][0], topic="extra")],
                             "services": large["services"]}),
        ("fully-specified-cycle", {"services": [dict(first, dependsOn=["observations"])] + sample["services"][1:]}),
        ("repeated-edge", {"events": [edge, edge]}),
    ):
        yield name, encoded(dict(sample, **change))
    for name, change in (
        ("reserved-con", {"id": "con"}), ("reserved-com", {"id": "com1"}),
        ("reserved-nul", {"id": "nul"}), ("windows-path", {"id": "a\\b"}),
        ("leading-digit", {"id": "9invalid"}), ("too-long", {"id": "a" * 41}),
        ("newline", {"id": "notes\n"}), ("not-string", {"id": True}),
        ("stack-path", {"stack": "a/b"}), ("package-version", {"stack": "node@22"}),
        ("store-value", {"store": "not valid"}), ("protocol", {"protocol": "ws"}),
        ("extra-service-key", {"command": "unused"}), ("null-dependencies", {"dependsOn": None}),
        ("dependency-map", {"dependsOn": {}}), ("self-dependency", {"dependsOn": ["identity"]}),
        ("unknown-dependency", {"dependsOn": ["absent"]}),
        ("duplicate-dependency", {"dependsOn": ["identity", "identity"]}),
    ):
        if name == "duplicate-dependency":
            rows = [first, dict(sample["services"][1], **change)]
        else:
            rows = [dict(first, **change)]
        yield name, encoded(dict(sample, services=rows, events=[]))
    for name, change in (("self-event", {"to": edge["from"]}), ("unknown-event", {"to": "unknown"}),
                         ("topic-shape", {"topic": "bad.topic"}), ("event-extra", {"url": "unused"})):
        yield name, encoded(dict(sample, events=[dict(edge, **change)]))
