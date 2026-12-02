const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { JSDOM } = require("jsdom");
const loadEditorModule = require("./helpers/loadEditorModule");

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://example.com" });
Object.assign(global, { window: dom.window, document: dom.window.document, MutationObserver: dom.window.MutationObserver });
const blocks = require("@wordpress/blocks");

/**
 * Registers the actual save function and transforms with WordPress's block registry.
 *
 * @param {string} directory Block directory name.
 * @param {object} [editor] Block placement selectors, defaulting to the document root.
 * @returns {string} Registered block name.
 */
function registerActualBlock(directory, editor = { getBlockRootClientId: () => "" }) {
  const metadata = require(`../../src/blocks/${directory}/block.json`);
  loadEditorModule(`blocks/${directory}/index.tsx`, {
    "./edit": () => null,
    "@wordpress/data": { select: () => editor },
    "@wordpress/block-editor": {
      store: "core/block-editor",
      InnerBlocks: { Content: () => blocks.__unstableGetInnerBlocksProps().children },
    },
    "@wordpress/blocks": {
      ...blocks,
      registerBlockType: (blockName, settings) => blocks.registerBlockType(blockName, {
        ...metadata, ...settings,
        // Core normally registers these block supports in the editor.
        attributes: {
          ...metadata.attributes,
          className: { type: "string" },
          lock: { type: "object" },
          metadata: { type: "object" },
          ...(metadata.supports?.anchor && { anchor: { type: "string" } }),
        },
      }),
    },
  });
  return metadata.name;
}

test("saved carousel cards keep their order and formatted content through a slider round trip", (t) => {
  blocks.registerBlockType("core/paragraph", {
    apiVersion: 3, title: "Paragraph", category: "text",
    attributes: { content: { type: "string", source: "html", selector: "p" } },
    save: ({ attributes }) => React.createElement("p", { dangerouslySetInnerHTML: { __html: attributes.content } }),
  });
  t.after(() => {
    for (const name of [carouselName, sliderName, cardName, "core/paragraph"]) blocks.unregisterBlockType(name);
  });
  const carouselName = registerActualBlock("carousel");
  const sliderName = registerActualBlock("content-slider");
  const cardName = registerActualBlock("info-card");
  // A saved document, independent of today's save implementation.
  const saved = `<!-- wp:rrze-elements/carousel {"title":"Projects","cardHeight":420,"headingLevel":3,"className":"is-style-marketing"} -->
<!-- wp:rrze-elements/info-card {"title":"Research","desktopImageUrl":"https://example.com/research.jpg","alt":"Our lab","desktopFocusPoint":{"x":0.25,"y":0.75},"scientificText":"H<sub>2</sub>O"} -->
<!-- wp:paragraph -->
<p>Details with <strong>formatting</strong> and a <a href="https://example.com/details">link</a>.</p>
<!-- /wp:paragraph -->
<!-- /wp:rrze-elements/info-card -->
<!-- wp:rrze-elements/info-card {"title":"Teaching","url":"https://example.com/teaching"} /-->
<!-- /wp:rrze-elements/carousel -->`;
  const [original] = blocks.parse(saved);
  const [slider] = blocks.switchToBlockType(original, sliderName);
  assert.equal(slider.name, sliderName);
  assert.equal(slider.attributes.cardListLayout, false);
  assert.equal(slider.attributes.align, "full");
  assert.equal(slider.attributes.isNestedWarning, undefined);
  assert.deepEqual(slider.innerBlocks, original.innerBlocks);
  const [savedSlider] = blocks.parse(blocks.serialize(slider));
  assert.equal(savedSlider.isValid, true);
  const [restored] = blocks.switchToBlockType(savedSlider, carouselName);
  assert.equal(restored.attributes.align, undefined);
  assert.equal(restored.attributes.cardListLayout, true);
  const [reopened] = blocks.parse(blocks.serialize(restored));
  for (const carousel of [original, reopened]) {
    assert.equal(carousel.isValid, true);
    assert.equal(carousel.name, "rrze-elements/carousel");
    assert.equal(carousel.attributes.title, "Projects");
    assert.equal(carousel.attributes.cardHeight, 420);
    assert.equal(carousel.attributes.headingLevel, 3);
    assert.equal(carousel.attributes.className, "is-style-marketing");
    assert.equal(carousel.innerBlocks.length, 2);
    const [research, teaching] = carousel.innerBlocks;
    for (const card of carousel.innerBlocks) {
      assert.equal(card.isValid, true);
      assert.equal(card.name, "rrze-elements/info-card");
    }
    assert.equal(research.attributes.title, "Research");
    assert.equal(research.attributes.desktopImageUrl, "https://example.com/research.jpg");
    assert.equal(research.attributes.alt, "Our lab");
    assert.deepEqual(research.attributes.desktopFocusPoint, { x: 0.25, y: 0.75 });
    assert.equal(research.attributes.scientificText, "H<sub>2</sub>O");
    assert.equal(research.innerBlocks.length, 1);
    assert.equal(research.innerBlocks[0].isValid, true);
    assert.equal(research.innerBlocks[0].attributes.content, 'Details with <strong>formatting</strong> and a <a href="https://example.com/details">link</a>.');
    assert.equal(teaching.attributes.title, "Teaching");
    assert.equal(teaching.attributes.url, "https://example.com/teaching");
    assert.equal(teaching.innerBlocks.length, 0);
  }
});

test("independent info cards retain their own height, style and link after saving", (t) => {
  registerActualBlock("info-card");
  t.after(() => blocks.unregisterBlockType("rrze-elements/info-card"));
  const [original] = blocks.parse('<!-- wp:rrze-elements/info-card {"title":"Independent","cardHeight":480,"className":"is-style-scientific","url":"https://example.com/details"} /-->');
  const [reopened] = blocks.parse(blocks.serialize(original));
  assert.equal(reopened.isValid, true);
  assert.equal(reopened.name, "rrze-elements/info-card");
  assert.equal(reopened.attributes.cardHeight, 480);
  assert.equal(reopened.attributes.className, "is-style-scientific");
  assert.equal(reopened.attributes.url, "https://example.com/details");
  assert.deepEqual(reopened.innerBlocks, []);
});

test("slider anchors, classes, locks and independent card settings survive both transforms and saving", (t) => {
  const sliderName = registerActualBlock("content-slider");
  const carouselName = registerActualBlock("carousel");
  registerActualBlock("info-card");
  t.after(() => {
    blocks.unregisterBlockType(carouselName);
    blocks.unregisterBlockType(sliderName);
    blocks.unregisterBlockType("rrze-elements/info-card");
  });
  const saved = `<!-- wp:rrze-elements/content-slider {"title":"Topics","cardHeight":560,"headingLevel":3,"anchor":"topics","className":"topics-section is-style-scientific","lock":{"move":true},"metadata":{"name":"Featured topics"}} -->
<!-- wp:rrze-elements/info-card {"title":"First","cardHeight":380,"desktopContentWidth":420,"url":"/first"} /-->
<!-- wp:rrze-elements/info-card {"title":"Second","className":"is-style-scientific"} /-->
<!-- /wp:rrze-elements/content-slider -->`;
  const [original] = blocks.parse(saved);
  const [converted] = blocks.switchToBlockType(original, carouselName);
  const [carousel] = blocks.parse(blocks.serialize(converted));
  assert.equal(carousel.isValid, true);
  assert.equal(carousel.attributes.anchor, "topics");
  assert.equal(carousel.attributes.cardListLayout, true);
  const [back] = blocks.switchToBlockType(carousel, sliderName);
  const [slider] = blocks.parse(blocks.serialize(back));
  assert.equal(slider.isValid, true);
  assert.deepEqual(slider.attributes, original.attributes);
  assert.equal(slider.attributes.anchor, "topics");
  assert.equal(slider.attributes.className, "topics-section is-style-scientific");
  assert.deepEqual(slider.attributes.lock, { move: true });
  assert.deepEqual(slider.attributes.metadata, { name: "Featured topics" });
  assert.equal(slider.attributes.cardHeight, 560);
  assert.equal(slider.attributes.headingLevel, 3);
  assert.deepEqual(slider.innerBlocks.map((card) => card.attributes.title), ["First", "Second"]);
  assert.equal(slider.innerBlocks[0].attributes.cardHeight, 380);
  assert.equal(slider.innerBlocks[0].attributes.desktopContentWidth, 420);
  assert.equal(slider.innerBlocks[1].attributes.className, "is-style-scientific");
  assert.equal(slider.innerBlocks[0].attributes.scientificText, "", "both containers already use the same style");
  assert.equal(slider.attributes.cardListLayout, false);
});

test("converting default containers copies only missing labels and saves both text versions", (t) => {
  const carouselName = registerActualBlock("carousel");
  const sliderName = registerActualBlock("content-slider");
  const cardName = registerActualBlock("info-card");
  t.after(() => [carouselName, sliderName, cardName].forEach((name) => blocks.unregisterBlockType(name)));

  const topic = blocks.createBlock(cardName, { subtitle: "Forschung", title: "Wasser &amp; Eis" });
  const figure = blocks.createBlock(cardName, { scientificText: "H<sub>2</sub>O" });
  for (const cards of [[], [topic, figure]]) {
    const carousel = blocks.createBlock(carouselName, { isNestedWarning: true }, cards);
    const [slider] = blocks.switchToBlockType(carousel, sliderName);
    const [back] = blocks.switchToBlockType(slider, carouselName);
    for (const block of [slider, back]) {
      assert.deepEqual(block.innerBlocks.map((card) => card.clientId), cards.map((card) => card.clientId));
      assert.equal(block.attributes.className, undefined);
      assert.equal(block.attributes.cardHeight, 350);
    }
    assert.equal(slider.attributes.cardListLayout, false);
    assert.equal(slider.attributes.isNestedWarning, undefined);
    assert.equal(back.attributes.cardListLayout, true);
    assert.equal(back.attributes.isNestedWarning, false);
    if (cards.length) {
      assert.deepEqual(slider.innerBlocks[0], topic);
      assert.deepEqual(slider.innerBlocks[1].attributes, { ...figure.attributes, title: "H2O" });
      assert.deepEqual(back.innerBlocks[0].attributes, { ...topic.attributes, scientificText: "Forschung – Wasser &amp; Eis" });
      assert.deepEqual(back.innerBlocks[1], slider.innerBlocks[1]);
      assert.equal(topic.attributes.scientificText, "");
      assert.equal(figure.attributes.title, "");
      const [reopened] = blocks.parse(blocks.serialize(back));
      assert.deepEqual(reopened.innerBlocks.map((card) => card.attributes), back.innerBlocks.map((card) => card.attributes));
    }
  }
});

test("the switcher offers Carousel only at the root and directly inside a dark group", (t) => {
  const carouselName = registerActualBlock("carousel");
  let parent;
  const sliderName = registerActualBlock("content-slider", {
    getBlockRootClientId: () => parent ? "parent" : "",
    getBlock: () => parent,
  });
  t.after(() => [carouselName, sliderName].forEach((name) => blocks.unregisterBlockType(name)));
  const slider = blocks.createBlock(sliderName);
  const carousel = blocks.createBlock(carouselName, { isNestedWarning: true });
  for (const [container, allowed] of [
    [null, true],
    [{ name: "core/group", attributes: { className: "custom is-style-dark other" } }, true],
    [{ name: "core/group", attributes: {} }, false],
    [{ name: "core/group", attributes: { className: "is-style-dark-accent" } }, false],
    [{ name: "core/column", attributes: { className: "is-style-dark" } }, false],
  ]) {
    parent = container;
    const targets = blocks.getPossibleBlockTransformations([slider]);
    assert.equal(targets.some(({ name }) => name === carouselName), allowed);
    assert.equal(blocks.switchToBlockType(slider, carouselName) !== null, allowed);
    assert.equal(blocks.switchToBlockType(carousel, sliderName)[0].name, sliderName);
  }
});

test("content slider styles survive saving without replacing card text or individual styles", (t) => {
  registerActualBlock("content-slider");
  registerActualBlock("info-card");
  t.after(() => {
    blocks.unregisterBlockType("rrze-elements/content-slider");
    blocks.unregisterBlockType("rrze-elements/info-card");
  });
  const type = blocks.getBlockType("rrze-elements/content-slider");
  assert.deepEqual(type.styles.map((style) => style.name), ["marketing", "scientific"]);
  for (const style of type.styles) {
    const original = blocks.createBlock("rrze-elements/content-slider", {
      className: `is-style-${style.name}`,
    }, [blocks.createBlock("rrze-elements/info-card", {
      title: "Preserved heading",
      subtitle: "Preserved topic",
      scientificText: "H<sub>2</sub>O: <strong>measurement</strong>",
      className: "is-style-marketing",
      imageObjectFit: "contain",
    })]);
    const [reopened] = blocks.parse(blocks.serialize(original));
    assert.equal(reopened.isValid, true);
    assert.equal(reopened.attributes.className, `is-style-${style.name}`);
    assert.deepEqual(reopened.innerBlocks[0].attributes, original.innerBlocks[0].attributes);
  }
});

test.after(() => {
  dom.window.close();
  delete global.window;
  delete global.document;
  delete global.MutationObserver;
});
