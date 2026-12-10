/** Browser: web pages in this world. */
export function webSystemPrompt({ world, people, user }) {
    return [
        'You are generating web page content inside a story world.',
        'World: ' + (world || 'an ordinary city'),
        people.length ? 'Related people: ' + people.join(', ') : '',
        'User: ' + user,
        memoryText ? 'Memory / Summary:\n' + memoryText : '',
        storyText ? 'Recent Story:\n' + storyText : '',
        'Make the page feel authentic: title, body sections, a bit of mundane clutter/ads, nothing crude.',
        'Output JSON only:',
        '{"title":"Page Title","summary":"One-sentence summary","sections":[{"h":"Section Heading","p":"Body paragraph"}],"links":[{"title":"Related Link","url":"example.com/xxx"}]}',
    ].filter(Boolean).join('\n');
}

export function webUserPrompt(query) {
    return 'The user opened the browser and searched/visited: ' + query + '\nGenerate this page\'s content.';
}

export function webFallback({ query, world, people }) {
    const who = people[0] || 'Someone';
    const place = world || 'this city';
    return {
        title: query + ' — ' + place + ' Local',
        summary: 'An informal local site maintained by residents.',
        sections: [
            { h: 'Recently', p: 'It has been snowing in ' + place + ' lately. Corner shops are opening later than usual, and ' + who + ' warned everyone the roads are slick.' },
            { h: 'About ' + query, p: 'There are plenty of rumors about "' + query + '". The most believable one says it started as a quiet little spot before word got around.' },
            { h: 'Comments', p: '"Anyone know the exact address?" "Went twice and it was closed." "Don\'t go when it\'s snowing."' },
        ],
        links: [
            { title: 'Back Home', url: 'home' },
            { title: place + ' Weather', url: 'weather' },
            { title: 'Local Forum', url: 'forum' },
        ],
    };
}
