<?php

declare(strict_types=1);

use RRZE\ElementsBlocks\BlockFrontend\Carousel;
use RRZE\ElementsBlocks\BlockFrontend\ContentSlider;
use RRZE\ElementsBlocks\BlockFrontend\InfoCard;

if (PHP_SAPI !== 'cli') {
    exit;
}

require dirname(__DIR__) . '/phpunit/bootstrap.php';

$card = new InfoCard();
$topics = ['Research', 'Teaching', 'Campus'];
foreach (['marketing', 'scientific'] as $appearance) {
    $context = new WP_Block([]);
    $context->context = [
        'rrze-elements/card-list-layout' => true,
        'rrze-elements/card-container-style' => 'is-style-' . $appearance,
    ];
    $items = '';
    foreach ($topics as $topic) {
        $items .= $card->render([
            'title' => $topic,
            'desktopContentWidth' => 520,
            'scientificText' => '<p>' . str_repeat('Forschungsinfrastruktur', 5) . '</p>',
            'url' => '#research',
        ], '', $context);
    }

    echo (new Carousel())->render(['title' => $appearance], $items);
}

$slides = '';
foreach ($topics as $topic) {
    $slides .= $card->render(['title' => $topic]);
}
echo (new ContentSlider())->render(['title' => 'Topics'], $slides);
