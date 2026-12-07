<?php
/**
 * Names the highscore list refuses (scores.php). Matched in lower case, with look-alike digits read
 * as letters (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, 8→b) and everything but letters removed.
 *
 *   words  refused anywhere in a name. Keep them long enough not to hit ordinary names
 *          ("ass" would block "Cassandra").
 *   names  refused as a whole name. Add an offensive entry's name here and deploy: it disappears
 *          from the list at once and is deleted with the next submission.
 *
 * Requested directly, this file outputs nothing (and api/.htaccess denies it anyway).
 */
return [
    'words' => [
        // English
        'fuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'bitch', 'bastard',
        'asshole', 'dickhead', 'motherf', 'retard', 'rapist', 'pedo', 'porn', 'penis', 'vagina',
        'blowjob', 'wank', 'jizz', 'hitler', 'heilhitler', 'siegheil', 'kkk',
        // German
        'scheiss', 'scheis', 'fotze', 'hurensohn', 'wichser', 'wixxer', 'arschloch', 'schlampe',
        'missgeburt', 'spast', 'kanake', 'schwuchtel', 'neger', 'judensau', 'fick',
        // the game's own Evil One is not a name for a player
        'satan', 'lucifer', 'antichrist',
    ],
    'names' => [
        'admin', 'administrator', 'moderator', 'support', 'faithinvaders',
        'jesus', 'christ', 'jesuschristus', 'jesuschrist', 'god', 'gott', 'allah',
    ],
];
