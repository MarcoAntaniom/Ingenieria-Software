import csv
import io
import re
import zipfile
from decimal import Decimal
from xml.sax.saxutils import escape

_INVALID_XML_CHARS_RE = re.compile(r'[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]')


def _clean_xml_text(value):
    text = '' if value is None else str(value)
    return _INVALID_XML_CHARS_RE.sub('', text)


def _col_letter(col_index):
    """Convierte índice 1-based en letra de columna Excel (1 -> A, 27 -> AA)."""
    letters = []
    while col_index > 0:
        col_index, remainder = divmod(col_index - 1, 26)
        letters.append(chr(65 + remainder))
    return ''.join(reversed(letters))


def _sanitize_sheet_name(name, fallback='Hoja'):
    cleaned = re.sub(r'[\\/*?:\[\]]', '', (name or '').strip())
    return (cleaned or fallback)[:31]


def generar_csv_bytes(headers, rows):
    """Genera un CSV UTF-8 con BOM para compatibilidad directa con Excel y caracteres latinos."""
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=',', quoting=csv.QUOTE_MINIMAL)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(['' if val is None else val for val in row])
    return ('\ufeff' + buffer.getvalue()).encode('utf-8')


def _build_worksheet_xml(headers, rows):
    all_rows = [headers] + list(rows)
    col_widths = [max(10, len(str(h)) + 4) for h in headers]

    for row in rows:
        for idx, val in enumerate(row):
            if idx < len(col_widths) and val is not None:
                col_widths[idx] = min(48, max(col_widths[idx], len(str(val)) + 3))

    cols_xml = ''.join(
        f'<col min="{idx}" max="{idx}" width="{width}" customWidth="1"/>'
        for idx, width in enumerate(col_widths, start=1)
    )

    rows_xml_parts = []
    for r_idx, row in enumerate(all_rows, start=1):
        is_header = r_idx == 1
        style_attr = ' s="1"' if is_header else ''
        cells_xml = []
        for c_idx, raw_val in enumerate(row, start=1):
            ref = f'{_col_letter(c_idx)}{r_idx}'
            if not is_header and isinstance(raw_val, (int, float, Decimal)) and not isinstance(raw_val, bool):
                cells_xml.append(f'<c r="{ref}"><v>{raw_val}</v></c>')
            else:
                text = escape(_clean_xml_text(raw_val))
                cells_xml.append(
                    f'<c r="{ref}" t="inlineStr"{style_attr}>'
                    f'<is><t xml:space="preserve">{text}</t></is></c>'
                )
        rows_xml_parts.append(f'<row r="{r_idx}">{"".join(cells_xml)}</row>')

    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<cols>{cols_xml}</cols>'
        f'<sheetData>{"".join(rows_xml_parts)}</sheetData>'
        '</worksheet>'
    )


def generar_xlsx_bytes(sheets):
    """
    Genera un archivo Excel `.xlsx` (OOXML SpreadsheetML) válido sin dependencias externas.
    `sheets`: lista de tuplas `(nombre_hoja, headers, rows)`.
    """
    normalized_sheets = [
        (_sanitize_sheet_name(name, f'Hoja{idx}'), headers, rows)
        for idx, (name, headers, rows) in enumerate(sheets, start=1)
    ]

    content_types_overrides = ''.join(
        f'<Override PartName="/xl/worksheets/sheet{idx}.xml" '
        f'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        for idx in range(1, len(normalized_sheets) + 1)
    )

    content_types_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/styles.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        f'{content_types_overrides}'
        '</Types>'
    )

    root_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="xl/workbook.xml"/>'
        '</Relationships>'
    )

    sheets_xml = ''.join(
        f'<sheet name="{escape(name)}" sheetId="{idx}" r:id="rId{idx}"/>'
        for idx, (name, _, _) in enumerate(normalized_sheets, start=1)
    )
    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f'<sheets>{sheets_xml}</sheets>'
        '</workbook>'
    )

    style_rel_id = len(normalized_sheets) + 1
    workbook_rels_items = ''.join(
        f'<Relationship Id="rId{idx}" '
        f'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        f'Target="worksheets/sheet{idx}.xml"/>'
        for idx in range(1, len(normalized_sheets) + 1)
    )
    workbook_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f'{workbook_rels_items}'
        f'<Relationship Id="rId{style_rel_id}" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" '
        'Target="styles.xml"/>'
        '</Relationships>'
    )

    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<fonts count="2">'
        '<font><sz val="11"/><name val="Calibri"/></font>'
        '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
        '</fonts>'
        '<fills count="3">'
        '<fill><patternFill patternType="none"/></fill>'
        '<fill><patternFill patternType="gray125"/></fill>'
        '<fill><patternFill patternType="solid"><fgColor rgb="FF0B3C5D"/><bgColor indexed="64"/></patternFill></fill>'
        '</fills>'
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        '<cellXfs count="2">'
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
        '</cellXfs>'
        '</styleSheet>'
    )

    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as zf:
        zf.writestr('[Content_Types].xml', content_types_xml)
        zf.writestr('_rels/.rels', root_rels_xml)
        zf.writestr('xl/workbook.xml', workbook_xml)
        zf.writestr('xl/_rels/workbook.xml.rels', workbook_rels_xml)
        zf.writestr('xl/styles.xml', styles_xml)
        for idx, (_, headers, rows) in enumerate(normalized_sheets, start=1):
            zf.writestr(f'xl/worksheets/sheet{idx}.xml', _build_worksheet_xml(headers, rows))

    return output.getvalue()
