<script lang="ts">
  import { siteUrl } from '../../src/lib/platform';
</script>

<p class="docs-lead">
  A StarNote notebook is a <code>.note</code> file. It is a zip archive of protocol buffer records, JSON
  documents, object lists and binary points files. SN Studio decodes these files to render, search, export
  and edit notebooks.
</p>

<div class="docs-callout is-warning">
  <p class="docs-callout-title">An unofficial description</p>
  <p>
    StarNote does not publish a format specification. This page describes what SN Studio reads and
    writes, based on notebooks exported from StarNote 1.5.4.1. Field names are descriptive names
    used in the SN Studio source. Unknown fields are preserved because the file is patched field by
    field. Treat this page as a field guide to real exports, not as an official standard.
  </p>
</div>

<h2>The container</h2>
<p>
  A <code>.note</code> file is a zip archive. Newer StarNote exports often wrap the notebook in an
  outer zip. That wrapper holds an <code>extraInfo</code> file with JSON such as
  <code>&#123;"version":2&#125;</code>, one <code>&lt;title&gt;.note</code> file at the top level,
  and shelf cover files under <code>userData/</code>. SN Studio checks for <code>extraInfo</code>,
  unwraps the single inner <code>.note</code> file and keeps the wrapper intact when it writes an edited
  copy.
</p>
<p>
  Inside the note, every entry sits under one document folder named after the notebook ID. Paths in
  the rest of this page are relative to that folder.
</p>

<pre><code
    >&lt;documentId&gt;/
  note/pb/note_info                            notebook record and library folder record
  extra/pb/extra                               extra record
  virtual/doc/pb/&lt;documentId&gt;                document settings record
  virtual/page/pb/...                          virtual page records
  template/json/&lt;pageId&gt;.template_json       page fill, dots and cover picture
  shape/&lt;pageId&gt;#&lt;listId&gt;#&lt;time&gt;.zip        zipped object list for one page layer
  point/&lt;pageId&gt;/&lt;pageId&gt;#&lt;pointsId&gt;#points   points for objects on that page
  resource/content/&lt;name&gt;.pdf                imported PDF files
  resource/data/...                            images, stickers, recordings
  document/&lt;documentId&gt;/...                   document-level templates and resources</code
  ></pre>

<p>
  Each <code>shape/</code> member is a small zip containing one entry named
  <code>&lt;pageId&gt;#&lt;listId&gt;</code>. That entry is a sequence of object records. Archive
  entries SN Studio does not understand are copied unchanged.
</p>

<h2>Protocol buffer records</h2>
<p>
  StarNote stores many records as protocol buffer messages without a published schema. SN Studio
  reads them by field number from the wire format. In these files:
</p>
<ul>
  <li>Strings are UTF-8. JSON is often stored as a string field.</li>
  <li>
    Colours are 32-bit ARGB values. They are written as varints that may be sign-extended to 64
    bits, and only the low 32 bits are used.
  </li>
  <li>
    Several files are a sequence of repeated field 1 messages. Each entry is a length-delimited
    field 1 record containing one message.
  </li>
  <li>
    Floating-point values in object records are little-endian float32. Points files use big-endian
    numbers.
  </li>
</ul>

<h2>Notebook record</h2>
<p>
  <code>note/pb/note_info</code> is a sequence of repeated field 1 messages. The first message is the
  notebook record. A second message, when present, is the library folder record.
</p>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Field</th>
        <th>Type</th>
        <th>Meaning</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>1</code></td>
        <td>string</td>
        <td>Notebook ID. This is also the name of the root folder.</td>
      </tr>
      <tr>
        <td><code>2</code>, <code>3</code></td>
        <td>varint</td>
        <td>Creation and modification times in Unix milliseconds.</td>
      </tr>
      <tr>
        <td><code>6</code></td>
        <td>string</td>
        <td>Title stored in the notebook.</td>
      </tr>
      <tr>
        <td><code>12</code></td>
        <td>JSON string</td>
        <td>
          Canvas settings with <code>pageInfoMap</code>. Each key is a page ID and each value has
          <code>width</code>, <code>height</code> and <code>colorTheme</code>. Width and height are
          page units rounded up to whole units.
        </td>
      </tr>
      <tr>
        <td><code>16</code></td>
        <td>varint</td>
        <td>Format marker. Known value is <code>5</code>. Its meaning is unknown.</td>
      </tr>
      <tr>
        <td><code>20</code></td>
        <td>JSON string</td>
        <td>
          Page list with <code>pageNameList</code>, an array of page IDs in reading order.
        </td>
      </tr>
    </tbody>
  </table>
</div>
<p>
  The second record, when present, has field <code>6</code> with the title of the StarNote library folder
  that contains the notebook. A notebook at the top of the library has no folder record.
</p>
<p>
  The extra record at <code>extra/pb/extra</code> has field <code>1</code> as a format marker with
  known value <code>1</code>. Its meaning is unknown.
</p>

<h2>Document and page records</h2>
<p>
  <code>virtual/doc/pb/&lt;documentId&gt;</code> is the document settings record. Field
  <code>9</code>
  is JSON with the default <code>colorTheme</code>. Field <code>10</code> is JSON with
  <code>version</code>, known value <code>0</code>.
</p>
<p>
  Each file under <code>virtual/page/pb/</code> is a sequence of repeated field 1 messages. Each message
  describes one page.
</p>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Field</th>
        <th>Type</th>
        <th>Meaning</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>1</code></td>
        <td>string</td>
        <td>Page ID.</td>
      </tr>
      <tr>
        <td><code>6</code></td>
        <td>JSON string</td>
        <td>
          Page rectangle in page units, with <code>left</code>, <code>top</code>, <code>right</code>
          and <code>bottom</code>. This is the size fallback for a page absent from
          <code>pageInfoMap</code>.
        </td>
      </tr>
      <tr>
        <td><code>8</code></td>
        <td>JSON string</td>
        <td>
          The page rectangle in PDF points. On a PDF-imported page this differs from field 6, which
          stays in page units.
        </td>
      </tr>
      <tr>
        <td><code>9</code></td>
        <td>string</td>
        <td>
          Content type. The value <code>import_pdf</code> marks a page that shows a PDF page.
        </td>
      </tr>
      <tr>
        <td><code>10</code></td>
        <td>string</td>
        <td>
          Stored path of the PDF, such as
          <code>document/&lt;documentId&gt;/resource/content/&lt;name&gt;.pdf</code>.
        </td>
      </tr>
      <tr>
        <td><code>11</code></td>
        <td>JSON string</td>
        <td>
          PDF page reference with a zero-based <code>pageIndex</code>. A page without a virtual page
          record is plain paper.
        </td>
      </tr>
    </tbody>
  </table>
</div>
<p>
  For a page in <code>pageInfoMap</code>, SN Studio takes the size and theme from the notebook
  record. Otherwise it uses the virtual page rectangle and the document default theme. The page size
  is in page units of 0.1 mm. A4 is 2100 by 2970. Imported PDF pages can have other sizes.
</p>

<h2>Page templates</h2>
<p>
  <code>template/json/&lt;pageId&gt;.template_json</code> controls the page background and cover. The
  fields SN Studio reads are:
</p>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Key</th>
        <th>Meaning</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>version</code></td>
        <td>
          Format marker with known values <code>1</code> (picture page) and <code>2</code> (dots).
        </td>
      </tr>
      <tr>
        <td><code>spacing</code></td>
        <td>Dot spacing in page units.</td>
      </tr>
      <tr>
        <td><code>isEnableFill</code>, <code>properties.fillAttr</code></td>
        <td>
          Page fill colour. Older templates use <code>isEnableFill</code> and newer ones use
          <code>fillAttr.enableColor</code>.
        </td>
      </tr>
      <tr>
        <td><code>properties.layoutType</code></td>
        <td>
          Background kind. Values seen include <code>LayoutDotted</code>,
          <code>LayoutFittedDotted</code> and <code>LayoutImage</code>. SN Studio draws the dot grid
          for <code>LayoutDotted</code> and the cover picture for <code>LayoutImage</code>.
        </td>
      </tr>
      <tr>
        <td><code>properties.radius</code></td>
        <td>Dot radius in page units.</td>
      </tr>
      <tr>
        <td><code>properties.strokeAttr</code></td>
        <td>
          Dot or line colour and width. <code>colorTransformMode</code> controls whether the stored colour
          is used as is or adapted for a dark page.
        </td>
      </tr>
      <tr>
        <td><code>properties.pageMargins</code></td>
        <td>Dot grid padding and spacing.</td>
      </tr>
      <tr>
        <td><code>properties.imageAttr.relativePath</code></td>
        <td>Path to the full-page cover picture for <code>LayoutImage</code>.</td>
      </tr>
    </tbody>
  </table>
</div>

<h2>Points files</h2>
<p>
  Pen strokes, shapes and some other objects store their points in a binary file under
  <code>point/&lt;pageId&gt;/</code>. The file is big-endian and contiguous. The header is 76 bytes:
</p>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Offset</th>
        <th>Size</th>
        <th>Content</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>0</code></td>
        <td>4</td>
        <td>Version, uint32. Known value is <code>1</code>.</td>
      </tr>
      <tr>
        <td><code>4</code></td>
        <td>36</td>
        <td>Page ID as ASCII, padded with spaces.</td>
      </tr>
      <tr>
        <td><code>40</code></td>
        <td>36</td>
        <td>Points file ID as ASCII, padded with spaces.</td>
      </tr>
      <tr>
        <td><code>76</code></td>
        <td>variable</td>
        <td>
          Segments, one per object. Each segment starts with a 4-byte zero prefix, then 16-byte
          point records.
        </td>
      </tr>
      <tr>
        <td>last 4</td>
        <td>4</td>
        <td>Offset of the segment index. The index sits immediately before this value.</td>
      </tr>
    </tbody>
  </table>
</div>
<p>Each 16-byte point record contains:</p>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Offset</th>
        <th>Size</th>
        <th>Content</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>0</code>, <code>4</code></td>
        <td>4 each</td>
        <td>X and Y as float32, in local object units.</td>
      </tr>
      <tr>
        <td><code>8</code>, <code>9</code></td>
        <td>1 each</td>
        <td>Tilt X and tilt Y as uint8.</td>
      </tr>
      <tr>
        <td><code>10</code></td>
        <td>2</td>
        <td>Pressure as uint16.</td>
      </tr>
      <tr>
        <td><code>12</code></td>
        <td>4</td>
        <td>Time since the first point in milliseconds, uint32.</td>
      </tr>
    </tbody>
  </table>
</div>
<p>
  The segment index has one 44-byte entry per segment: a 36-byte object UUID as ASCII, a uint32
  offset and a uint32 length. The length includes the 4-byte zero prefix.
</p>

<h2>Pages and objects</h2>
<p>
  A page's objects are spread across zip files named
  <code>shape/&lt;pageId&gt;#&lt;listId&gt;#&lt;timestamp&gt;.zip</code>. Each holds one object
  list. StarNote appends new lists as the page changes. For each object UUID, SN Studio keeps the
  copy with the highest modification time, and the newest list breaks a tie.
</p>
<p>
  Erasing an object does not remove its record. The object stays in the list with deleted flag field <code
    >15</code
  >
  set to <code>1</code>. SN Studio can hide, show or highlight those objects while the original file
  is unchanged.
</p>
<p>Objects are painted in three layers:</p>
<ol>
  <li>Objects with <code>KEY_BOTTOM</code> set (for example highlighters) are drawn first.</li>
  <li>Other objects are drawn next, in creation time order.</li>
  <li>Tape is drawn last so it covers ink under it.</li>
</ol>

<h3>Object record fields</h3>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Field</th>
        <th>Type</th>
        <th>Meaning</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>1</code></td><td>string</td><td>Object UUID.</td></tr>
      <tr
        ><td><code>2</code>, <code>3</code></td><td>varint</td><td
          >Creation and modification times in Unix milliseconds.</td
        ></tr
      >
      <tr
        ><td><code>4</code></td><td>uint32 varint</td><td
          >Main colour as ARGB. This is ink for strokes and text, outline for shapes and tables, and
          fill for tape.</td
        ></tr
      >
      <tr
        ><td><code>5</code></td><td>float32</td><td
          >Stroke width in local units for pens, shapes and tape.</td
        ></tr
      >
      <tr
        ><td><code>7</code></td><td>JSON string</td><td
          >Bounds in local units: <code>left</code>, <code>top</code>, <code>right</code>,
          <code>bottom</code>.</td
        ></tr
      >
      <tr
        ><td><code>8</code></td><td>JSON string</td><td
          >Affine transform as <code>values</code> with nine numbers in row-major order. Omitted means
          identity.</td
        ></tr
      >
      <tr
        ><td><code>9</code></td><td>JSON string</td><td
          >Text style for a text box: <code>alignType</code>, <code>fontFace</code>, bold, italic,
          underline, vertical, <code>textSize</code>, <code>textSpacing</code>,
          <code>textWidth</code>
          and <code>textHeight</code>.</td
        ></tr
      >
      <tr
        ><td><code>10</code></td><td>string</td><td
          >Plain text for a text box, or tag list JSON for a tag.</td
        ></tr
      >
      <tr
        ><td><code>11</code></td><td>JSON string</td><td
          >Brush settings for a pen stroke, such as pressure range, DPI and smoothing.</td
        ></tr
      >
      <tr><td><code>12</code></td><td>varint</td><td>Object kind. See the table below.</td></tr>
      <tr
        ><td><code>14</code></td><td>JSON string</td><td
          >Resource record for an image, sticker or recording: <code>uniqueId</code>,
          <code>relativePath</code>, and for recordings <code>title</code> and
          <code>audioDuration</code>.</td
        ></tr
      >
      <tr
        ><td><code>15</code></td><td>varint</td><td
          >Deleted flag. <code>1</code> means erased or deleted.</td
        ></tr
      >
      <tr
        ><td><code>16</code></td><td>string</td><td>Points file ID for an object with points.</td
        ></tr
      >
      <tr
        ><td><code>17</code></td><td>JSON string</td><td
          >Line style, such as <code>lineStyle.type</code>. Known types are 0 solid, 1 dashed and 2
          dotted.</td
        ></tr
      >
      <tr><td><code>18</code></td><td>string</td><td>Layer or list ID.</td></tr>
      <tr
        ><td><code>20</code></td><td>JSON string</td><td
          >Extra data. For shapes this holds <code>featureCollection</code> as a JSON string. For recordings
          it holds the transcript.</td
        ></tr
      >
      <tr
        ><td><code>22</code></td><td>string</td><td
          >Formatted text as Android-style HTML for a text box.</td
        ></tr
      >
      <tr><td><code>23</code></td><td>uint32 varint</td><td>Shape fill colour as ARGB.</td></tr>
      <tr
        ><td><code>24</code></td><td>JSON string</td><td
          >Attributes stored as <code
            >&#123;"a": &#123;...&#125;, "repo": &#123;...&#125;&#125;</code
          >. Both maps hold the same keys, and <code>repo</code> is read. Keys include
          <code>KEY_SHAPE_VERSION</code>, <code>KEY_TABLE_INFO</code>,
          <code>KEY_EXCERPT_INFO</code>, <code>KEY_BOTTOM</code>, <code>KEY_ROUND_CORNER</code>,
          <code>KEY_NEW_SUB_SHAPE_TYPE</code>
          and <code>KEY_TAPE_FILL_STYLE</code>.</td
        ></tr
      >
      <tr
        ><td><code>25</code></td><td>bytes</td><td
          >Embedded points in sync-folder records. SN Studio moves them to standalone points files
          when it writes a backup <code>.note</code>.</td
        ></tr
      >
      <tr
        ><td><code>26</code></td><td>JSON string</td><td
          >Overflow reference for an object reaching in from another page: <code
            >shapeReferenceBean</code
          >
          with <code>isValid</code>, <code>matrixValues</code>, <code>pageId</code> and
          <code>shapeId</code>.</td
        ></tr
      >
    </tbody>
  </table>
</div>

<h3>Object kinds</h3>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Kind</th>
        <th>Value</th>
        <th>Notes</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Ballpoint</td><td><code>2</code></td><td>Pen stroke.</td></tr>
      <tr><td>Fountain</td><td><code>5</code></td><td>Pen stroke.</td></tr>
      <tr
        ><td>Highlighter</td><td><code>15</code></td><td>Pen stroke drawn on the bottom layer.</td
        ></tr
      >
      <tr
        ><td>Text</td><td><code>16</code></td><td
          >Text box with style, plain text and optional HTML.</td
        ></tr
      >
      <tr><td>Image</td><td><code>19</code></td><td>Picture stored as a resource.</td></tr>
      <tr
        ><td>Recording</td><td><code>23</code></td><td
          >Voice recording filed under the notebook ID, not a page.</td
        ></tr
      >
      <tr
        ><td>Sticker</td><td><code>35</code></td><td
          >Resource object with geometry from its points segment.</td
        ></tr
      >
      <tr
        ><td>Tape</td><td><code>39</code></td><td
          >Shape comes from <code>KEY_NEW_SUB_SHAPE_TYPE</code>: 1 rectangle, 7 straight, 36
          freeform.</td
        ></tr
      >
      <tr
        ><td>Shape</td><td><code>40</code></td><td
          >Geometry and paints in the <code>featureCollection</code> JSON string.</td
        ></tr
      >
      <tr
        ><td>Excerpt</td><td><code>41</code></td><td
          >Rectangle list, note and colour in <code>KEY_EXCERPT_INFO</code>.</td
        ></tr
      >
      <tr
        ><td>Tag</td><td><code>45</code></td><td>One or more labels with colours in field 10.</td
        ></tr
      >
      <tr><td>Pencil</td><td><code>46</code></td><td>Pen stroke.</td></tr>
      <tr><td>Calligraphy</td><td><code>47</code></td><td>Pen stroke.</td></tr>
      <tr><td>Soft paint</td><td><code>49</code></td><td>Pen stroke.</td></tr>
      <tr
        ><td>Overflow</td><td><code>2000</code></td><td
          >Copy of an object from a neighbouring page, placed with an affine matrix.</td
        ></tr
      >
      <tr
        ><td>Table</td><td><code>406657105</code></td><td
          >Grid sizes, cell spans and fills in <code>KEY_TABLE_INFO</code>.</td
        ></tr
      >
    </tbody>
  </table>
</div>

<h3>Shapes, tables, text and PDF pages</h3>
<ul>
  <li>
    <strong>Shapes.</strong> Field 20 holds <code>featureCollection</code> as a JSON string. The
    collection has a <code>version</code> and a <code>features</code> array. Each feature has geometry
    (a type and coordinates), optional fill and stroke attributes, a line style, and for wave lines wavelength
    and amplitude. Fill colour is also stored in field 23.
  </li>
  <li>
    <strong>Tables.</strong> <code>KEY_TABLE_INFO</code> in field 24 holds <code>cells</code> with
    row, column, spans, merge flag and fill, plus <code>rowHeights</code>, <code>colWidths</code>
    and <code>tableAttr</code> with border colour, width and header flags. The table JSON is kept
    twice, under both <code>a</code> and <code>repo</code>.
  </li>
  <li>
    <strong>Rich text.</strong> Field 22 holds Android-style HTML with a
    <code>&lt;version data-client="android" data-version="2"&gt;</code> marker. The parser handles blocks,
    line breaks, bold, italic, underline, font face, font colour and alignment. Text boxes without HTML
    fall back to plain text and line breaks in field 10.
  </li>
  <li>
    <strong>PDF pages.</strong> A virtual page record with content type <code>import_pdf</code>
    names a PDF under <code>resource/content/</code> and a zero-based page index. The PDF sits under the
    page as a background. StarNote sizes the page to the PDF page.
  </li>
  <li>
    <strong>Overflow pieces.</strong> A tape or other object that crosses a page break has an overflow
    record on the next page. SN Studio resolves each reference to a drawable copy of the source object
    using the reference matrix.
  </li>
</ul>

<h2>Format markers and versioning</h2>
<p>
  StarNote does not write its own app version into a notebook. Instead, several parts carry their
  own version markers. SN Studio records every value it meets and compares it with values seen in
  notebooks from StarNote 1.5.4.1. The Info panel lists each marker and its values.
</p>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Marker</th>
        <th>Where it is stored</th>
        <th>Known values</th>
        <th>New value blocks .note saving</th>
      </tr>
    </thead>
    <tbody>
      <tr
        ><td>Export wrapper</td><td><code>extraInfo</code> version, or none without a wrapper</td
        ><td><code>none</code>, <code>2</code></td><td>Yes</td></tr
      >
      <tr
        ><td>Points files</td><td>Version in the points file header</td><td><code>1</code></td><td
          >Yes</td
        ></tr
      >
      <tr
        ><td>Notebook record</td><td><code>note_info</code> field 16</td><td><code>5</code></td><td
          >Yes</td
        ></tr
      >
      <tr
        ><td>Extra record</td><td><code>extra/pb/extra</code> field 1</td><td><code>1</code></td><td
          >Yes</td
        ></tr
      >
      <tr
        ><td>Document layout</td><td><code>virtual/doc</code> field 10 <code>version</code></td><td
          ><code>0</code></td
        ><td>Yes</td></tr
      >
      <tr
        ><td>Page templates</td><td>Template JSON <code>version</code></td><td
          ><code>1</code>, <code>2</code></td
        ><td>Yes</td></tr
      >
      <tr
        ><td>Object attributes</td><td><code>KEY_SHAPE_VERSION</code> in field 24</td><td
          ><code>2</code></td
        ><td>Yes</td></tr
      >
      <tr
        ><td>Shape data</td><td><code>featureCollection</code> <code>version</code> in field 20</td
        ><td><code>4</code></td><td>Yes</td></tr
      >
      <tr
        ><td>Shape parts</td><td>Each feature <code>version</code> in shape data</td><td
          ><code>1</code></td
        ><td>Yes</td></tr
      >
      <tr
        ><td>Text boxes</td><td><code>&lt;version&gt;</code> tag in field 22 HTML</td><td
          ><code>android 2</code></td
        ><td>No</td></tr
      >
      <tr><td>Object kinds</td><td>Object field 12</td><td>See the kind table</td><td>No</td></tr>
    </tbody>
  </table>
</div>
<p>
  A new value in a marker that blocks saving turns <code>.note</code> saving off for that notebook. SN
  Studio still opens the notebook as far as it can and still exports PDF, PNG, SVG and JSON. This rule
  prevents the writer from changing a layout it has not been tested against. A text box HTML version or
  an unknown object kind does not block saving because the writer does not rewrite those parts. Unknown
  objects are copied unchanged.
</p>

<h2>How SN Studio writes edits</h2>
<p>
  The desktop writer patches the original zip instead of rebuilding it. Unchanged entries keep their
  local headers, compressed data, central directory records, names, timestamps and attributes. A
  replaced entry keeps its metadata and gets new data, checksum and sizes. This keeps
  StarNote-specific details intact.
</p>
<ul>
  <li>
    <strong>Changes are targeted.</strong> Only shape lists that contain an edited object and templates
    for pages with a colour edit are rewritten. Inside a record, only fields named by the edit change.
  </li>
  <li>
    <strong>Deleting sets a flag.</strong> Removing an object sets field 15 to <code>1</code>. Its
    points and record stay in the archive, as they do after StarNote's eraser runs.
  </li>
  <li>
    <strong>Colours are written where objects keep them.</strong> Field 4 changes for every object.
    Shape feature JSON and table <code>KEY_TABLE_INFO</code> change when their fill or stroke colours
    match. Page and dot colours change in the page template JSON.
  </li>
  <li>
    <strong>Moves and resizes write geometry.</strong> The new affine transform goes to field 8 and page-space
    bounds go to field 7.
  </li>
  <li>
    <strong>New strokes get new records.</strong> A stroke written in SN Studio is added to the end of
    the page's newest shape list, with its points in a new points file. A page without a shape list gets
    a new one.
  </li>
  <li>
    <strong>Wrapper and history are kept.</strong> When a notebook came in an export wrapper, the
    wrapper and its other entries stay, and only the inner <code>.note</code> changes. The
    <code>stash/</code> folder, which holds StarNote's undo history, is not edited.
  </li>
  <li>
    <strong>Every written file is checked.</strong> SN Studio decodes the result again and compares it
    with the original and the planned edits. It refuses the file if anything failed to decode or an edit
    is missing.
  </li>
</ul>
<p>
  Some view changes are not stored in a <code>.note</code> file: replacement templates, hidden
  template or page colours, hidden PDF pages, width scale, cropping, page order and deleted pages.
  Tags, excerpts and coloured words inside text box HTML keep some old colours because the writer
  does not rewrite those parts. The
  <a href={siteUrl('/help/more/formats')}>Export formats</a> help page lists these limits for users.
</p>

<h2>Known limits</h2>
<ul>
  <li>
    The format is read from StarNote 1.5.4.1 exports. Newer StarNote versions may add fields or
    change markers. SN Studio detects marker changes but cannot understand unknown layouts.
  </li>
  <li>Zip64 archives are not supported. Real notebooks are far below that size.</li>
  <li>
    Importing an edited notebook back into StarNote, including one with added strokes or one written
    from a sync folder, has not been tested against every StarNote version.
  </li>
  <li>
    Field meanings marked unknown above have the same value in every sample seen so far. The decoder
    records them so a future change is visible.
  </li>
</ul>

<p class="docs-footnote">
  The implementation lives in <code>src/lib/format/</code>. Start with <code>note.ts</code> for
  reading, <code>noteArchive.ts</code> for unzipping and wrappers, <code>strokeWriter.ts</code> for
  strokes, <code>noteWriter.ts</code> for edits, <code>zipPatch.ts</code> for zip patching, and
  <code>formatVersion.ts</code> for version markers.
</p>
