import json

import pytest
from pydantic import ValidationError

from publication_probe import lesson_package
from zungara.adult.release import AdultRelease


def read(package):
    return AdultRelease.model_validate_json(json.dumps(package))


def test_release_id_depends_on_content_and_normalizes_line_endings():
    package = lesson_package()
    original = read(package)
    assert original.paragraphs()["lesson"][1] == "A complete example excerpt."
    package["sections"][0]["text"] = package["sections"][0]["text"].replace("\n", "\r\n")
    assert read(package).revision_id == original.revision_id
    package["definition"] = "A different definition"
    assert read(package).revision_id != original.revision_id


@pytest.mark.parametrize(
    "modify",
    [
        lambda value: value.update(nameCode="ar-rahim"),
        lambda value: value.update(schemaVersion=2),
        lambda value: value["review"].update(status="editorial_review"),
        lambda value: value["review"].update(reference="  "),
        lambda value: value["sections"].reverse(),
        lambda value: value["sections"][0].update(text="  "),
        lambda value: value["passages"][0].update(paragraphIndex=2),
        lambda value: value["passages"][0].update(sourceUrl="javascript:alert(1)"),
        lambda value: value["passages"].append(value["passages"][0]),
    ],
)
def test_reject_invalid_publication_package(modify):
    package = lesson_package()
    modify(package)
    with pytest.raises(ValidationError):
        read(package)
