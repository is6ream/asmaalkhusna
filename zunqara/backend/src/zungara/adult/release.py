"""Validated content package for publishing an adult reading lesson."""

import json
from typing import Annotated, Literal
from uuid import NAMESPACE_URL, UUID, uuid5

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, HttpUrl, StringConstraints, field_validator, model_validator


def clean_text(value):
    if isinstance(value, str):
        if "\x00" in value:
            raise ValueError("Text must not contain NUL")
        return value.replace("\r\n", "\n").replace("\r", "\n")
    return value


Key = Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]*$")]
Label = Annotated[str, StringConstraints(min_length=1, max_length=200), BeforeValidator(clean_text)]
Text = Annotated[str, StringConstraints(min_length=1, max_length=32_000), BeforeValidator(clean_text)]
SectionCode = Literal["lesson", "root", "practice"]
SECTION_ORDER = ("lesson", "root", "practice")


class PackageModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True, frozen=True)


class ReviewedLesson(PackageModel):
    status: Literal["approved"]
    reference: Label


class Section(PackageModel):
    code: SectionCode
    title: Label
    text: Text


class Passage(PackageModel):
    anchor: Key
    sectionCode: SectionCode
    paragraphIndex: Annotated[int, Field(ge=0)]
    sourceKey: Key
    sourceTitle: Annotated[str, StringConstraints(min_length=1, max_length=300), BeforeValidator(clean_text)]
    sourceUrl: HttpUrl

    @field_validator("sourceUrl")
    @classmethod
    def secure_source(cls, url: HttpUrl) -> HttpUrl:
        if url.scheme != "https" or url.username is not None or url.password is not None:
            raise ValueError("Use an HTTPS source URL without credentials")
        return url


class AdultRelease(PackageModel):
    schemaVersion: Literal[1]
    nameCode: Literal["ar-rahman"]
    sourceEdition: Key
    review: ReviewedLesson
    arabic: Label
    translation: Label
    definition: Text
    sections: tuple[Section, Section, Section]
    passages: Annotated[tuple[Passage, ...], Field(max_length=32)]

    @model_validator(mode="after")
    def check_lesson(self):
        if tuple(item.code for item in self.sections) != SECTION_ORDER:
            raise ValueError("Sections must be ordered as lesson, root, practice")

        anchors = set()
        paragraphs = self.paragraphs()
        for item in self.passages:
            if item.anchor in anchors or not item.anchor.startswith(self.nameCode + "."):
                raise ValueError(f"Duplicate or invalid passage anchor: {item.anchor}")
            anchors.add(item.anchor)
            targets = paragraphs[item.sectionCode]
            if item.paragraphIndex >= len(targets) or not targets[item.paragraphIndex].strip():
                raise ValueError(f"Passage points to an empty or missing paragraph: {item.anchor}")
        return self

    def paragraphs(self) -> dict[SectionCode, list[str]]:
        return {item.code: item.text.split("\n\n") for item in self.sections}

    @property
    def revision_id(self) -> UUID:
        canonical = json.dumps(self.model_dump(mode="json"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        return uuid5(NAMESPACE_URL, f"https://zungara.local/catalog/names/adult/release/{canonical}")
