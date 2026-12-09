/*
 * Project data. This is the ONLY file you need to edit to put in real content.
 *
 *  type   : 'stills' | 'motion'
 *  tag    : category label shown next to the type
 *  client : brand shown in the bottom-left badge (matches assets/icons/clients/<key>.svg if present)
 *  count  : number of stills (stills) — or duration "mm:ss" (motion)
 *  images : array of image URLs. Leave empty to use generated placeholder art.
 *  video  : mp4/webm URL for motion projects. Leave empty for the placeholder player.
 *
 * Tags / counts / clients below are PLACEHOLDERS — only the 21 project names come from the original site.
 */


window.REMY = {
  email: 'bookings@remyshoots.co.za',
  tagline: ['documenting emotion,', 'movement and meaning.'],
  clients: ['Under Armour', 'Nike', 'Netflix', 'Puma', 'Vans', 'Sony', 'Crocs', "Levi's", 'New Balance', 'Red Bull', 'Airbnb', 'Warner Music Group', 'Monster Energy', 'NBA', 'Vox Media', 'Aston Martin', 'Bloomberg', 'Adidas', 'Martell', 'Fujifilm'],
  // Shown at the end of the LAST project (instead of "next project"). Write anything you like.
  end: { label: 'the end', title: 'thank you', sub: 'say hello: bookings@remyshoots.co.za', href: 'mailto:bookings@remyshoots.co.za' },
  about: 'Multi-award winning Johannesburg production studio. Photography and film documenting emotion, movement and meaning — for brands and culture since 2016.',
  projects: [
    {images:["https://i.pinimg.com/1200x/cd/de/cd/cddecde8a405bbc9f83765d2da2e04b6.jpg","https://i.pinimg.com/736x/93/8e/f9/938ef9f536bfc7ae2c5cf0c654d653d9.jpg"], slug: 'totalsports-womens-race',      name: "TotalSports Women's Race",      type: 'stills', tag: 'Events',    client: 'Totalsports',  count: 9,  year: 2025, hue: 355 },
    {images:["https://i.pinimg.com/736x/6d/be/20/6dbe20ae69235fa109caaa20f15cd7da.jpg"], slug: 'netflix-comic-con-cpt',        name: 'Netflix @ Comic Con CPT',       type: 'stills', tag: 'Events',    client: 'Netflix',      count: 12, year: 2025, hue: 350 },
    {images:["https://i.pinimg.com/736x/32/56/88/3256882ecef59c7842d418397af6bfb9.jpg"], slug: 'o-studioza',                   name: 'O_StudioZA',                    type: 'stills', tag: 'Fashion',   client: 'O_StudioZA',   count: 8,  year: 2025, hue: 30 },
    {images:[], slug: 'studio88_branded-x-adidasza',  name: '@studio88_branded x @adidasza', type: 'stills', tag: 'Campaign',  client: 'Adidas',       count: 10, year: 2025, hue: 210 },
    {images:[], slug: 'redbull-x-tetris',             name: 'Red bull x Tetris',             type: 'motion', tag: 'Events',    client: 'Red Bull',     count: '01:12', year: 2025, hue: 225 },
    {images:[], slug: 'red-bull-x-kunye-records',     name: 'Red bull x KUNYE Records',      type: 'motion', tag: 'Music',     client: 'Red Bull',     count: '02:04', year: 2024, hue: 5 },
    {images:[], slug: 'puma-slipstream',              name: 'Puma Slipstream',               type: 'motion', tag: 'Editorial', client: 'Puma',         count: '00:31', year: 2024, hue: 195, video: '' },
    {images:[], slug: 'be-an-all-star',               name: 'Be An All Star',                type: 'motion', tag: 'Campaign',  client: 'NBA',          count: '00:45', year: 2024, hue: 40 },
    {images:[], slug: 'vans-sandton-opening',         name: 'Vans Sandton Opening',          type: 'stills', tag: 'Events',    client: 'Vans',         count: 11, year: 2024, hue: 10 },
    {images:[], slug: 'new-balance-2002r',            name: 'New Balance 2002R',             type: 'motion', tag: 'Campaign',  client: 'New Balance',  count: '00:58', year: 2024, hue: 150 },
    {images:[], slug: 'crocs-x-sportscene',           name: 'Crocs x Sportscene',            type: 'stills', tag: 'Campaign',  client: 'Crocs',        count: 7,  year: 2024, hue: 95 },
    {images:[], slug: 'johnnie-walker-afro-exchange', name: 'Johnnie Walker Afro Exchange',  type: 'motion', tag: 'Events',    client: 'Johnnie Walker', count: '01:20', year: 2023, hue: 25 },
    {images:[], slug: 'maybelline-africa',            name: 'Maybelline Africa',             type: 'motion', tag: 'Beauty',    client: 'Maybelline',   count: '00:40', year: 2023, hue: 320 },
    {images:[], slug: 'glenfiddich-experience',       name: 'Glenfiddich Experience',        type: 'stills', tag: 'Events',    client: 'Glenfiddich',  count: 10, year: 2023, hue: 35 },
    {images:[], slug: 'nedbank-polo',                 name: 'Nedbank Polo',                  type: 'stills', tag: 'Sport',     client: 'Nedbank',      count: 9,  year: 2023, hue: 140 },
    {images:[], slug: 'instax-in-alexandra',          name: 'Instax in Alexandra',           type: 'stills', tag: 'Documentary', client: 'Fujifilm',   count: 14, year: 2023, hue: 55 },
    {images:[], slug: 'braam-fashion-week',           name: 'Braam Fashion Week',            type: 'stills', tag: 'Fashion',   client: 'Braam',        count: 13, year: 2022, hue: 280 },
    {images:[], slug: 'trinidad-james',               name: 'Trinidad James',                type: 'stills', tag: 'Music',     client: 'Trinidad James', count: 8, year: 2022, hue: 200 },
    {images:[], slug: 'curtissy-li-king-billius',     name: 'Curtissy Li & King Billius',    type: 'stills', tag: 'Portrait',  client: 'Curtissy Li',  count: 9,  year: 2022, hue: 340 },
    {images:[], slug: 'kylablac',                     name: 'kylablac',                      type: 'stills', tag: 'Portrait',  client: 'kylablac',     count: 6,  year: 2022, hue: 0 },
    {images:[], slug: 'slaps-reel',                   name: 'Slaps Reel',                    type: 'motion', tag: 'Reel',      client: 'Remy Shoots',  count: '01:30', year: 2025, hue: 260 }
  ]
};