import { strToU8, zipSync } from 'fflate'
import type { StatisticsRow } from './notebookStatistics'

const sheets = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packageNs = 'http://schemas.openxmlformats.org/package/2006'

function escapeXml(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\r', '&#13;')
}

export function statisticsWorkbook(columns: string[], rows: StatisticsRow[]) {
  const values = [columns, ...rows.map(row => columns.map(column => row.values[column] ?? ''))]
  const sheet = values.map(row => '<row>' + row.map(value =>
    typeof value === 'number' && Number.isFinite(value)
      ? '<c><v>' + value + '</v></c>'
      : '<c t="inlineStr"><is><t xml:space="preserve">' + escapeXml(String(value)) + '</t></is></c>',
  ).join('') + '</row>').join('')
  return zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="' + packageNs + '/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels': strToU8('<Relationships xmlns="' + packageNs + '/relationships"><Relationship Id="rId1" Type="' + office + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<workbook xmlns="' + sheets + '" xmlns:r="' + office + '"><sheets><sheet name="Statistiche" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships xmlns="' + packageNs + '/relationships"><Relationship Id="rId1" Type="' + office + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet xmlns="' + sheets + '"><sheetData>' + sheet + '</sheetData></worksheet>'),
  })
}
