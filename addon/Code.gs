/**
 * Proofline for Google Docs. Reads the math you typed in this Doc and swaps it for clean equations.
 * It can only touch the Doc it is attached to. The math is worked out in the sidebar, on your device.
 * @OnlyCurrentDoc
 */
function onOpen() {
  DocumentApp.getUi().createMenu('Proofline').addItem('Open the sidebar', 'showProofline').addToUi();
}

function showProofline() {
  DocumentApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('Sidebar').setTitle('Proofline'));
}

var TAG = 'Proofline: ';   // an equation remembers what was typed in its title, so it can be checked again later

function lineText_(p) {
  for (var i = 0; i < p.getNumChildren(); i++) {
    var c = p.getChild(i);
    if (c.getType() === DocumentApp.ElementType.INLINE_IMAGE) {
      var title = c.asInlineImage().getAltTitle() || '';
      if (title.indexOf(TAG) === 0) return { text: title.slice(TAG.length), done: true };
    }
  }
  return { text: p.getText(), done: false };
}

function isLine_(el) {
  var t = el.getType();
  return t === DocumentApp.ElementType.PARAGRAPH || t === DocumentApp.ElementType.LIST_ITEM;
}

/** The selected lines, or every line if nothing is selected. */
function readDoc() {
  var doc = DocumentApp.getActiveDocument(), body = doc.getBody(), selection = doc.getSelection(), wanted = null;
  if (selection) {
    wanted = {};
    selection.getRangeElements().forEach(function (r) {
      var el = r.getElement();
      while (el && el.getParent() && el.getParent().getType() !== DocumentApp.ElementType.BODY_SECTION) el = el.getParent();
      if (el && el.getParent()) wanted[body.getChildIndex(el)] = true;
    });
  }
  var lines = [];
  for (var i = 0; i < body.getNumChildren(); i++) {
    var el = body.getChild(i);
    if ((wanted && !wanted[i]) || !isLine_(el)) continue;
    var t = lineText_(el);
    lines.push({ i: i, text: t.text, done: t.done });
  }
  return { lines: lines, selected: !!wanted };
}

/** Finds the line again and refuses to write if someone has changed it since it was read. */
function lineAt_(i, was) {
  var body = DocumentApp.getActiveDocument().getBody(), el = i < body.getNumChildren() ? body.getChild(i) : null;
  if (!el || !isLine_(el) || lineText_(el).text !== was) throw new Error('The Doc has changed. Read it again first.');
  return el;
}

function addPicture_(p, pic) {
  var blob = Utilities.newBlob(Utilities.base64Decode(pic.png), 'image/png', 'equation.png');
  var image = p.appendInlineImage(blob);
  image.setWidth(pic.w);
  image.setHeight(pic.h);
  image.setAltDescription(pic.alt);
  if (pic.src) image.setAltTitle(TAG + pic.src);
}

function formatLines(jobs) {
  jobs.forEach(function (job) { var p = lineAt_(job.i, job.was); p.clear(); addPicture_(p, job.pic); });
  return jobs.length;
}

function fixLine(i, was, text) {
  var p = lineAt_(i, was);
  p.clear();
  p.appendText(text);
}

/** Adds each step under line i: a sentence, then its equation. */
function addSteps(i, was, steps) {
  lineAt_(i, was);
  var body = DocumentApp.getActiveDocument().getBody(), at = i + 1;
  steps.forEach(function (s) {
    body.insertParagraph(at++, s.text);
    if (s.pic) addPicture_(body.insertParagraph(at++, ''), s.pic);
  });
}
