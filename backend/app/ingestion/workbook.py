"""Limits on an uploaded file, so a small one cannot fill the memory."""

import io
import zipfile
from collections.abc import Iterable, Iterator
from typing import Any

import openpyxl

MAX_ROWS = 10_000  # Filled rows, over all sheets.
MAX_COLUMNS = 40
MAX_SHEETS = 100
MAX_UNZIPPED = 30 * 1024 * 1024
# Excel's own last row. A file can name a later one, and reading up to it would never end.
LAST_ROW = 1_048_576
# Text and styles are loaded whole, before any row.
LOADED_WHOLE = ("sharedstrings.xml", "styles.xml")
MAX_LOADED_WHOLE = 6 * 1024 * 1024
MAX_LOADED_TAGS = 400_000


class FileTooBig(ValueError):
    pass


def open_workbook(content: bytes) -> openpyxl.Workbook:
    too_big = FileTooBig("This workbook is too large once opened. Split it into smaller files.")
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        parts = archive.infolist()
        if sum(part.file_size for part in parts) > MAX_UNZIPPED:
            raise too_big
        for part in parts:
            if part.filename.lower().endswith(LOADED_WHOLE) and (
                part.file_size > MAX_LOADED_WHOLE
                or archive.read(part).count(b"<") > MAX_LOADED_TAGS
            ):
                raise too_big
    workbook = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True)
    if len(workbook.worksheets) > MAX_SHEETS:
        raise FileTooBig(f"This workbook has more than {MAX_SHEETS} sheets. Split it.")
    return workbook


class RowLimit:
    """Passes rows on until a file has used up its share. One per file."""

    def __init__(self) -> None:
        self._filled = 0
        self._seen = 0

    def rows(self, rows: Iterable[Any]) -> Iterator[Any]:
        for number, row in enumerate(rows, start=1):
            self._seen += 1
            row = row[:MAX_COLUMNS]
            is_filled = any(value not in (None, "") for value in row)
            self._filled += is_filled
            if self._filled > MAX_ROWS or self._seen > 2 * LAST_ROW:
                raise FileTooBig(f"A file can have {MAX_ROWS:,} rows. Split it into smaller files.")
            if number <= MAX_ROWS:
                yield row
            elif is_filled:
                raise FileTooBig(
                    f"Row {number:,} has something in it, far below the rest. "
                    "Clear the stray cell, or split the file."
                )

    def sheet(self, sheet: Any, max_row: int = LAST_ROW) -> Iterator[tuple[Any, ...]]:
        # The size a file states can be wrong, so read what is there.
        sheet.reset_dimensions()
        return self.rows(sheet.iter_rows(values_only=True, max_row=max_row, max_col=MAX_COLUMNS))
