export type Movie = {
  id: string;
  title: string;
  director: string;
  year: number;
  genre: string;
  hue: number;
  description: string;
};

export const movies: Movie[] = [
  {
    id: '1',
    title: 'Midnight Tram',
    director: 'Mara Voss',
    year: 2021,
    genre: 'Noir',
    hue: 250,
    description: 'A night conductor finds a ticket for a stop that does not exist on any map.',
  },
  {
    id: '2',
    title: 'Copper Sky',
    director: 'Luca Bellini',
    year: 2019,
    genre: 'Drama',
    hue: 20,
    description: 'Two siblings restore a rusted funicular to keep their mountain town alive.',
  },
  {
    id: '3',
    title: 'Glass Orchard',
    director: 'Hana Mori',
    year: 2023,
    genre: 'Fantasy',
    hue: 150,
    description: 'An orchard of glass trees rings every time someone in the city tells a lie.',
  },
  {
    id: '4',
    title: 'The Long Platform',
    director: 'Nina Petrov',
    year: 2018,
    genre: 'Comedy',
    hue: 45,
    description: 'A delayed train strands a wedding party on the longest platform in Europe.',
  },
  {
    id: '5',
    title: 'Salt & Signal',
    director: 'Elias Strand',
    year: 2022,
    genre: 'Thriller',
    hue: 195,
    description: 'A lighthouse keeper receives radio messages from a ship that sank years ago.',
  },
  {
    id: '6',
    title: 'Neon Depot',
    director: 'Jules Chen',
    year: 2024,
    genre: 'Sci-Fi',
    hue: 300,
    description: 'Retired tram robots start a night club in the depot where they were built.',
  },
  {
    id: '7',
    title: 'Last Stop: Aurora',
    director: 'Ida Lind',
    year: 2020,
    genre: 'Adventure',
    hue: 170,
    description: 'A northern line runs once a year, straight into the lights of the aurora.',
  },
  {
    id: '8',
    title: 'Quiet Harbor',
    director: 'Sofia Ribeiro',
    year: 2017,
    genre: 'Romance',
    hue: 345,
    description: 'Letters left on a harbor tram bench connect two strangers across decades.',
  },
];

export const getMovie = (id: string) => movies.find((movie) => movie.id === id);
