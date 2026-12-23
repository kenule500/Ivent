import { internalMutation, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";

interface SampleRegistrationQuestion {
  questionId: string;
  label: string;
  helpText?: string;
  type: "short_text" | "long_text" | "single_select" | "checkbox";
  required: boolean;
  options?: string[];
  position: number;
}

interface SampleEvent {
  title: string;
  description: string;
  category: string;
  tags: string[];
  city?: string;
  state?: string;
  venue: string;
  address: string;
  capacity: number;
  ticketType: "free" | "paid";
  ticketPrice?: number;
  coverImage: string;
  themeColor: string;
  locationType?: "physical" | "online";
  currency?: string;
  status?: "published" | "cancelled";
  // Set to seed an event that already happened (for post-event flows).
  daysAgo?: number;
  // Fill every seat so the event reads as sold out.
  soldOut?: boolean;
  sponsors?: { name: string; logo?: string }[];
  registrationQuestions?: SampleRegistrationQuestion[];
}

// Sample events data with Unsplash images - Nigerian Edition 🇳🇬
const SAMPLE_EVENTS: SampleEvent[] = [
  {
    title: "React 19 Workshop: Master the New Features",
    description: `Join us for an intensive hands-on workshop diving deep into React 19's revolutionary features! 

In this session, you'll learn about:
- The new Actions API and how it simplifies form handling
- Server Components and their impact on performance
- The improved use() hook and its practical applications
- Asset loading improvements for better UX
- Migration strategies from React 18

Whether you're a seasoned React developer or just getting started, this workshop will equip you with the knowledge to build faster, more efficient applications. Bring your laptop and be ready to code!

Light refreshments will be provided. Limited seats available.`,
    category: "tech",
    tags: ["tech", "react", "javascript", "frontend"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Co-Creation+Hub+Yaba+Lagos",
    address: "Co-Creation Hub, 777 Adeniran Ogunsanya Street, Surulere, Lagos",
    capacity: 50,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=1200&q=80",
    themeColor: "#4c1d95",
  },
  {
    title: "AI & Machine Learning Meetup - Building with LLMs",
    description: `Explore the exciting world of Large Language Models and learn how to integrate them into your applications!

This meetup covers:
- Introduction to LLM APIs (OpenAI, Anthropic, Google)
- Prompt engineering best practices
- Building RAG applications
- Fine-tuning strategies
- Real-world use cases and demos

Network with fellow AI enthusiasts and developers. Q&A session included.

Pizza and drinks provided!`,
    category: "tech",
    tags: ["tech", "ai", "machine-learning", "llm"],
    city: "Abuja",
    state: "FCT",
    venue: "https://maps.google.com/?q=Hub671+Abuja",
    address: "Hub671, 671 Adetokunbo Ademola Crescent, Wuse 2, Abuja",
    capacity: 100,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&q=80",
    themeColor: "#1e3a8a",
  },
  {
    title: "Indie Music Night - Acoustic Sessions",
    description: `An evening of soulful acoustic performances by indie artists from across Nigeria!

Featuring:
- 5 handpicked indie bands
- Unplugged performances
- Open mic session (limited slots)
- Meet & greet with artists

Experience the raw talent of upcoming musicians in an intimate setting. Perfect for music lovers who appreciate authentic, heartfelt performances.

Food and beverages available for purchase at the venue.`,
    category: "music",
    tags: ["music", "indie", "acoustic", "live"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Hard+Rock+Cafe+Victoria+Island+Lagos",
    address: "Hard Rock Cafe, 1076 Adetokunbo Ademola Street, Victoria Island, Lagos",
    capacity: 120,
    ticketType: "paid",
    ticketPrice: 5000,
    coverImage: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1200&q=80",
    themeColor: "#831843",
  },
  {
    title: "Startup Networking Breakfast",
    description: `Connect with fellow entrepreneurs, investors, and startup enthusiasts over breakfast!

What to expect:
- Speed networking sessions
- Pitch practice opportunities
- One-on-one mentor meetings
- Funding insights from VCs
- Success stories from local founders

This is your chance to expand your professional network, find potential co-founders, or get valuable feedback on your startup idea.

Continental breakfast included in registration.`,
    category: "business",
    tags: ["business", "networking", "startup", "entrepreneurship"],
    city: "Port Harcourt",
    state: "Rivers",
    venue: "https://maps.google.com/?q=Hotel+Presidential+Port+Harcourt",
    address: "Hotel Presidential, 14 Aba Road, Port Harcourt",
    capacity: 40,
    ticketType: "paid",
    ticketPrice: 3000,
    coverImage: "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Weekend Photography Walk - Lagos Street Stories",
    description: `Capture the vibrant streets of Lagos through your lens!

Join our photography walk covering:
- Lekki Market's bustling stalls
- Hidden architectural gems in Victoria Island
- Street food and portraits
- Golden hour shooting at the Lekki-Ikoyi Link Bridge
- Post-processing tips

Suitable for all skill levels. Bring your camera (phone cameras welcome too!). Our experienced photographer will guide you through composition techniques and storytelling through images.

Suya and zobo stops included along the way!`,
    category: "art",
    tags: ["art", "photography", "culture", "walking-tour"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Lekki+Ikoyi+Link+Bridge+Lagos",
    address: "Lekki-Ikoyi Link Bridge Toll Gate, Lekki, Lagos",
    capacity: 25,
    ticketType: "paid",
    ticketPrice: 8000,
    coverImage: "https://images.unsplash.com/photo-1554080353-a576cf803bda?w=1200&q=80",
    themeColor: "#92400e",
  },
  {
    title: "Full Stack Development Bootcamp - Day 1",
    description: `Kickstart your journey to becoming a full-stack developer!

Day 1 covers:
- Setting up your development environment
- Git & GitHub fundamentals
- HTML5 & CSS3 essentials
- Introduction to JavaScript
- Building your first webpage

This is the first session of our 6-week bootcamp series. Perfect for beginners who want to break into tech. No prior coding experience required!

Laptop required. Course materials provided.`,
    category: "education",
    tags: ["education", "coding", "fullstack", "beginner"],
    city: "Abuja",
    state: "FCT",
    venue: "https://maps.google.com/?q=AltSchool+Africa+Abuja",
    address: "AltSchool Africa Hub, 12 Aminu Kano Crescent, Wuse 2, Abuja",
    capacity: 30,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&q=80",
    themeColor: "#7f1d1d",
  },
  {
    title: "Sunday Football Tournament",
    description: `5-a-side football tournament for amateur players!

Tournament details:
- 8 teams competing
- Round-robin + knockout format
- Prizes for top 3 teams
- Best player award
- Free jersey for all participants

Register as a team (5 players + 2 substitutes) or individually (we'll match you with a team).

Referee provided. Water and energy drinks available. Medical support on standby.`,
    category: "sports",
    tags: ["sports", "football", "tournament", "fitness"],
    city: "Port Harcourt",
    state: "Rivers",
    venue: "https://maps.google.com/?q=Adokiye+Amiesimaka+Stadium+Port+Harcourt",
    address: "Adokiye Amiesimaka Stadium, Aba Road, Port Harcourt",
    capacity: 56,
    ticketType: "paid",
    ticketPrice: 3500,
    coverImage: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Healthy Cooking Workshop - Nigerian Plant-Based Cuisine",
    description: `Learn to create delicious, nutritious plant-based meals with a Nigerian twist!

Workshop includes:
- 5 complete recipes to master (including vegan egusi and jollof)
- Ingredient selection tips at local markets
- Meal prep strategies
- Nutritional balancing
- Recipe booklet to take home

Our chef instructor will guide you through preparing a full plant-based Nigerian meal from appetizer to dessert. All ingredients and cooking equipment provided.

Taste everything you cook! Great for health enthusiasts and curious foodies alike.`,
    category: "food",
    tags: ["food", "cooking", "health", "vegan"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=The+Yard+Restaurant+Lekki+Lagos",
    address: "The Yard Restaurant, Lekki Phase 1, Lagos",
    capacity: 20,
    ticketType: "paid",
    ticketPrice: 12000,
    coverImage: "https://images.unsplash.com/photo-1466637574441-749b8f19452f?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Morning Yoga & Meditation Retreat",
    description: `Start your weekend with peace and mindfulness!

Session includes:
- 60-minute Hatha Yoga practice
- 30-minute guided meditation
- Breathing techniques (Pranayama)
- Sound healing session
- Healthy breakfast

Suitable for all levels - modifications provided for beginners. Our certified instructor creates a welcoming space for everyone.

Yoga mats provided. Please wear comfortable clothing.`,
    category: "health",
    tags: ["health", "yoga", "meditation", "wellness"],
    city: "Abuja",
    state: "FCT",
    venue: "https://maps.google.com/?q=Millennium+Park+Abuja",
    address: "Millennium Park, Maitama, Abuja",
    capacity: 35,
    ticketType: "paid",
    ticketPrice: 4500,
    coverImage: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=1200&q=80",
    themeColor: "#4c1d95",
  },
  {
    title: "Gaming Tournament - Valorant Championship",
    description: `Compete in the ultimate Valorant showdown!

Tournament format:
- 16 teams (5v5)
- Single elimination bracket
- Best of 3 matches
- Prize pool: ₦500,000
- Live streaming on Twitch

All skill levels welcome. Bring your own peripherals (mouse, headset). High-spec PCs and stable internet provided.

Energy drinks and snacks available. Exciting commentary and crowd interaction!`,
    category: "gaming",
    tags: ["gaming", "esports", "valorant", "tournament"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Genesys+Tech+Hub+Ikeja+Lagos",
    address: "Genesys Tech Hub, Ikeja, Lagos",
    capacity: 80,
    ticketType: "paid",
    ticketPrice: 2000,
    coverImage: "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&q=80",
    themeColor: "#7f1d1d",
  },
  {
    title: "Women in Tech: Leadership Panel Discussion",
    description: `Inspiring stories and insights from women leaders in Nigeria's tech ecosystem!

Panel features:
- CTOs from top Nigerian startups
- Engineering managers from global tech companies
- Successful tech entrepreneurs
- VC partners focusing on women-led startups

Topics covered:
- Breaking barriers in tech
- Building inclusive teams
- Work-life integration
- Career growth strategies
- Mentorship importance

Open to all genders. Q&A session and networking lunch included.`,
    category: "networking",
    tags: ["networking", "women-in-tech", "leadership", "career"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Radisson+Blu+Victoria+Island+Lagos",
    address: "Radisson Blu Anchorage Hotel, 4326 Akin Adesola Street, Victoria Island, Lagos",
    capacity: 40,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1573164713988-8665fc963095?w=1200&q=80",
    themeColor: "#831843",
  },
  {
    title: "Hiking Obudu Mountain - Weekend Adventure",
    description: `Experience the breathtaking beauty of Obudu Mountain Resort on this beginner-friendly hike!

Itinerary:
- Day 1: Guided hike up Obudu Plateau (8km trek)
- Overnight stay at the mountain resort
- Day 2: Sunrise view at the peak & descent

Package includes:
- Experienced trek leader
- Accommodation at the resort
- All meals during trek
- First aid kit
- Photography assistance

Moderate fitness level required. Age 16+ recommended.

Transport from Lagos/Enugu available at additional cost.`,
    category: "outdoor",
    tags: ["outdoor", "hiking", "adventure", "camping"],
    city: "Calabar",
    state: "Cross River",
    venue: "https://maps.google.com/?q=Obudu+Mountain+Resort+Cross+River",
    address: "Obudu Mountain Resort, Obudu, Cross River State",
    capacity: 20,
    ticketType: "paid",
    ticketPrice: 25000,
    coverImage: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Community Clean-up Drive - Beach Edition",
    description: `Join hands to keep our beaches clean and beautiful!

Activity plan:
- Beach cleanup (2 hours)
- Waste segregation workshop
- Marine conservation talk
- Group photo session
- Certificate of participation

All cleaning materials provided. Wear comfortable clothes you don't mind getting dirty. Sunscreen and hat recommended.

Refreshments provided. A great way to give back to nature while meeting like-minded people!`,
    category: "community",
    tags: ["community", "environment", "volunteer", "beach"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Elegushi+Beach+Lagos",
    address: "Elegushi Beach, Ikate-Elegushi, Lagos",
    capacity: 100,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&q=80",
    themeColor: "#1e3a8a",
  },
  {
    title: "JavaScript Performance Optimization Masterclass",
    description: `Level up your JS skills with advanced performance techniques!

Topics covered:
- Memory management & garbage collection
- Event loop deep dive
- Web Workers & multithreading
- Code splitting strategies
- Bundle optimization with Webpack/Vite
- React performance patterns
- Profiling with Chrome DevTools

Intermediate JavaScript knowledge required. Bring your laptop with Node.js installed.

Code examples and cheat sheets provided.`,
    category: "tech",
    tags: ["tech", "javascript", "performance", "advanced"],
    city: "Abuja",
    state: "FCT",
    venue: "https://maps.google.com/?q=Transcorp+Hilton+Abuja",
    address: "Transcorp Hilton Conference Centre, 1 Aguiyi Ironsi Street, Maitama, Abuja",
    capacity: 40,
    ticketType: "paid",
    ticketPrice: 10000,
    coverImage: "https://images.unsplash.com/photo-1627398242454-45a1465c2479?w=1200&q=80",
    themeColor: "#92400e",
  },
  {
    title: "Indie Game Dev Jam - 48 Hour Challenge",
    description: `Create a game from scratch in 48 hours!

Event highlights:
- Theme revealed at start
- Solo or team participation (max 4)
- Mentorship from industry devs
- Game engine workshops (Unity/Godot)
- Asset creation support
- Final showcase & judging

Prizes for:
- Best Overall Game
- Most Innovative Mechanic
- Best Art Style
- People's Choice

Sleeping bags welcome. Food and drinks provided throughout.`,
    category: "gaming",
    tags: ["gaming", "game-development", "hackathon", "indie"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Zone+Tech+Park+Gbagada+Lagos",
    address: "Zone Tech Park, 1 Gbagada Industrial Scheme, Gbagada, Lagos",
    capacity: 60,
    ticketType: "paid",
    ticketPrice: 5000,
    coverImage: "https://images.unsplash.com/photo-1556438064-2d7646166914?w=1200&q=80",
    themeColor: "#4c1d95",
  },
  {
    title: "AI Product Building Workshop - From Idea to MVP",
    description: `Learn to build AI-powered products from scratch in this hands-on workshop!

What you'll build:
- AI-powered customer support chatbot
- Intelligent document summarizer
- Smart recommendation engine prototype

Skills covered:
- Product ideation with AI capabilities
- API integration (OpenAI, Anthropic, Google)
- Prompt engineering for production
- UI/UX for AI products
- Deployment and scaling basics

Perfect for product managers, entrepreneurs, and developers looking to add AI to their toolkit. No prior ML experience needed - we focus on practical application!

Lunch and refreshments included. Bring your laptop!`,
    category: "tech",
    tags: ["tech", "ai", "product", "startup"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Microsoft+Africa+Development+Centre+Lagos",
    address: "Microsoft ADC, 1081 Adetokunbo Ademola Street, Victoria Island, Lagos",
    capacity: 40,
    ticketType: "paid",
    ticketPrice: 15000,
    coverImage: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=1200&q=80",
    themeColor: "#4c1d95",
  },
  {
    title: "Startup Founder's Breakfast - Funding & Growth Stories",
    description: `Connect with fellow founders and learn from successful entrepreneurs over breakfast!

Featured speakers:
- Series B founder sharing fundraising journey
- Angel investor revealing what they look for
- Growth hacker with proven scaling strategies
- Failed startup founder sharing lessons learned

Agenda:
- 8:00 AM - Networking breakfast
- 9:00 AM - Panel discussion
- 10:00 AM - Q&A session
- 10:30 AM - One-on-one speed networking

This intimate gathering is perfect for early-stage founders, aspiring entrepreneurs, and anyone interested in the Nigerian startup ecosystem.

Continental breakfast and unlimited coffee included!`,
    category: "business",
    tags: ["business", "startup", "networking", "entrepreneurship"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Eko+Hotels+Victoria+Island+Lagos",
    address: "Eko Hotels & Suites, 1415 Adetokunbo Ademola Street, Victoria Island, Lagos",
    capacity: 35,
    ticketType: "paid",
    ticketPrice: 5000,
    coverImage: "https://images.unsplash.com/photo-1515187029135-18ee286d815b?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Weekend Photography Masterclass - Portrait & Street",
    description: `Elevate your photography skills with professional techniques!

Day 1 - Portrait Photography:
- Lighting setups (natural & artificial)
- Posing and directing subjects
- Camera settings for portraits
- Live model shoot session
- Post-processing in Lightroom

Day 2 - Street Photography:
- Finding compelling stories
- Composition techniques
- Candid vs posed shots
- Photo walk in Lekki and VI
- Ethics in street photography

Equipment: DSLR/Mirrorless camera required (no phone cameras for this workshop). Tripod optional.

All skill levels welcome. You'll leave with a portfolio of stunning images!

Snacks and beverages provided both days.`,
    category: "art",
    tags: ["art", "photography", "workshop", "creative"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Nike+Art+Gallery+Lekki+Lagos",
    address: "Nike Art Gallery, 2663 Eleko Beach Road, Lekki, Lagos",
    capacity: 20,
    ticketType: "paid",
    ticketPrice: 25000,
    coverImage: "https://images.unsplash.com/photo-1542038784456-1ea8e935640e?w=1200&q=80",
    themeColor: "#92400e",
  },
  {
    title: "Corporate Football Tournament - Season 3",
    description: `The biggest corporate football showdown in Lagos is back!

Tournament format:
- 12 corporate teams competing
- 7-a-side format
- League stage + knockout rounds
- Professional referees and scoring
- Live commentary

Prizes:
- Winner: ₦1,000,000 + Trophy
- Runner-up: ₦500,000
- Best Striker, Goalkeeper & Player awards

Register your company team (7 players + 4 substitutes). Individual registrations also open - we'll form mixed teams.

What's included:
- Professional football pitch
- Match balls and equipment
- Refreshments throughout
- Team jerseys
- Photos & videos

Perfect for team building and corporate bonding!`,
    category: "sports",
    tags: ["sports", "football", "corporate", "tournament"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Tafawa+Balewa+Square+Lagos",
    address: "Tafawa Balewa Square, Broad Street, Lagos Island, Lagos",
    capacity: 180,
    ticketType: "paid",
    ticketPrice: 5000,
    coverImage: "https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Mindfulness & Stress Management for Professionals",
    description: `Combat workplace stress with evidence-based mindfulness techniques!

This workshop is designed for busy professionals who want to:
- Reduce anxiety and stress
- Improve focus and productivity
- Better manage work-life balance
- Build emotional resilience
- Enhance decision-making clarity

Session includes:
- Understanding stress response
- Guided meditation practice
- Breathing techniques for instant calm
- Mindful communication at work
- Creating daily wellness routines
- Apps and tools for continued practice

Led by a certified mindfulness coach with 10+ years of corporate wellness experience.

Yoga mats and meditation cushions provided. Wear comfortable clothing.

Healthy snacks and herbal teas included.`,
    category: "health",
    tags: ["health", "wellness", "mindfulness", "corporate"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Landmark+Centre+Victoria+Island+Lagos",
    address: "Landmark Centre, Water Corporation Road, Victoria Island, Lagos",
    capacity: 25,
    ticketType: "paid",
    ticketPrice: 9000,
    coverImage: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=1200&q=80",
    themeColor: "#831843",
  },
  {
    title: "Suya & Grill Masterclass: A Taste of Nigeria",
    description: `Join us for an evening of grilling mastery! Learn the secrets to crafting the perfect suya, asun, and other Nigerian grilled delicacies. You'll leave with new skills and a full stomach.`,
    category: "food",
    tags: ["food"],
    city: "Port Harcourt",
    state: "Rivers",
    venue: "https://maps.google.com/?q=Hotel+Presidential+Port+Harcourt",
    address: "Hotel Presidential Event Hall, Aba Road, Port Harcourt",
    capacity: 10,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=1200&q=80",
    themeColor: "#831843",
  },
  {
    title: "React & Next.js: Building the Future of Web Applications",
    description: `Explore the latest advancements in React and Next.js, and discover how these technologies are shaping modern web development. This event provides insights into server-side rendering, performance optimization, and the future roadmap for building scalable and efficient web applications. Attendees will gain practical knowledge and explore best practices for leveraging these powerful tools.`,
    category: "tech",
    tags: ["tech"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Microsoft+Africa+Development+Centre+Lagos",
    address: "Microsoft ADC, 1081 Adetokunbo Ademola Street, Victoria Island, Lagos",
    capacity: 75,
    ticketType: "paid",
    ticketPrice: 2500,
    coverImage: "https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=1200&q=80",
    themeColor: "#1e3a8a",
  },
  {
    title: "DevOps & Cloud Native Conference Lagos",
    description: `A full-day conference on shipping and operating modern cloud infrastructure.

Tracks:
- Kubernetes in production (including hands-on sandbox labs)
- CI/CD pipelines with GitHub Actions
- Observability: logs, metrics and traces
- Platform engineering and internal developer portals

Speakers from Nigerian fintechs and global cloud providers. Lunch, swag and certificate included.`,
    category: "tech",
    tags: ["tech", "devops", "kubernetes", "cloud"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Landmark+Centre+Victoria+Island+Lagos",
    address: "Landmark Centre, Water Corporation Road, Victoria Island, Lagos",
    capacity: 250,
    ticketType: "paid",
    ticketPrice: 20000,
    coverImage: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80",
    themeColor: "#1e3a8a",
    sponsors: [
      { name: "CloudNova Africa" },
      { name: "Paystack" },
      { name: "KubeLabs NG" },
    ],
    registrationQuestions: [
      {
        questionId: "tshirt-size",
        label: "T-shirt size",
        type: "single_select",
        required: true,
        options: ["S", "M", "L", "XL", "XXL"],
        position: 0,
      },
      {
        questionId: "dietary",
        label: "Any dietary requirements?",
        helpText: "We cater for most needs — let us know.",
        type: "short_text",
        required: false,
        position: 1,
      },
    ],
  },
  {
    title: "Afrobeats Summer Festival",
    description: `The biggest outdoor Afrobeats party of the season!

Line-up:
- 10 live acts across two stages
- DJ takeovers between sets
- Food village with 20+ vendors
- Art installations and photo zones

Gates open at 2 PM. No re-entry. 18+ only. VIP tickets include front-stage access and a dedicated bar.`,
    category: "music",
    tags: ["music", "afrobeats", "festival", "outdoor"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Onikan+Stadium+Lagos",
    address: "Onikan Stadium, King George V Road, Onikan, Lagos",
    capacity: 500,
    ticketType: "paid",
    ticketPrice: 15000,
    coverImage: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=1200&q=80",
    themeColor: "#831843",
    sponsors: [{ name: "Star Lager" }, { name: "Spotify Africa" }],
  },
  {
    title: "Lagos City Fun Run - 10K Edition",
    description: `Lace up for a scenic 10K through the heart of Lagos!

Route: Falomo Bridge → Ikoyi → Lekki-Ikoyi Link Bridge → finish at Muri Okunola Park.

Included:
- Race bib and timing chip
- Finisher medal
- Water stations every 2K
- Post-race fruit and smoothies
- Free race-day photos

Bag drop and changing tents available. Walkers welcome — 3 hour cutoff.`,
    category: "sports",
    tags: ["sports", "running", "fitness", "10k"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Falomo+Bridge+Ikoyi+Lagos",
    address: "Falomo Bridge Roundabout, Ikoyi, Lagos",
    capacity: 300,
    ticketType: "paid",
    ticketPrice: 2000,
    coverImage: "https://images.unsplash.com/photo-1452626038306-9aae5e071dd3?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Virtual Product Design Sprint Workshop",
    description: `A live, online workshop where you'll run a compressed design sprint on a real product brief.

You'll practice:
- Problem framing and lightning talks
- Crazy 8s sketching
- Rapid prototyping in Figma
- Remote user-test facilitation

Cameras on, Miro board provided. Recording shared with all registrants afterwards.`,
    category: "art",
    tags: ["art", "design", "figma", "workshop"],
    venue: "https://meet.google.com/ivent-design-sprint",
    address: "Online - meeting link shared after registration",
    capacity: 60,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=1200&q=80",
    themeColor: "#4c1d95",
    locationType: "online",
  },
  {
    title: "Remote Work & Digital Nomad Meetup (Online)",
    description: `Monthly virtual hangout for remote workers, freelancers and digital nomads across Africa.

Agenda:
- Lightning intros from 3 remote teams hiring
- Talk: getting paid across borders (taxes, tools, gotchas)
- Open discussion: coworking spots and visa tips
- Virtual coffee roulette networking

Join from anywhere. Link emailed 1 hour before start.`,
    category: "networking",
    tags: ["networking", "remote-work", "career"],
    venue: "https://meet.google.com/ivent-nomad-meetup",
    address: "Online - meeting link shared after registration",
    capacity: 150,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=1200&q=80",
    themeColor: "#1e3a8a",
    locationType: "online",
  },
  {
    title: "Cybersecurity Fundamentals Webinar",
    description: `Free evening webinar covering the security basics every developer should know.

Topics:
- OWASP Top 10 with live demos
- Secrets management and environment hygiene
- Phishing and social engineering red flags
- Q&A with a working penetration tester

Beginner friendly. Slides and a checklist shared with attendees.`,
    category: "tech",
    tags: ["tech", "security", "webinar"],
    venue: "https://meet.google.com/ivent-security-101",
    address: "Online - meeting link shared after registration",
    capacity: 200,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&q=80",
    themeColor: "#7f1d1d",
    locationType: "online",
  },
  {
    title: "Jollof Wars: Abuja Food Festival",
    description: `Nigeria vs Ghana vs Senegal — settle the jollof debate one plate at a time!

What's happening:
- Blind tasting of 8 competing jollof kitchens
- Live cook-off on the main stage
- Small-chops market and zobo bar
- People's choice voting for the Golden Pot

Ticket includes 3 tasting tokens. Extra tokens available on site.`,
    category: "food",
    tags: ["food", "festival", "jollof", "culture"],
    city: "Abuja",
    state: "FCT",
    venue: "https://maps.google.com/?q=Eagle+Square+Abuja",
    address: "Eagle Square, Central Business District, Abuja",
    capacity: 400,
    ticketType: "paid",
    ticketPrice: 3500,
    coverImage: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=1200&q=80",
    themeColor: "#92400e",
  },
  {
    title: "Kano Tech Community Meetup",
    description: `The northern tech community gets together!

Session plan:
- Talk: building for low-bandwidth users
- Demo hour: 5 community projects
- Announcements: hackathon dates and scholarships
- Networking over tea and masa

Everyone welcome — students, founders and the curious. Conduct code applies.`,
    category: "tech",
    tags: ["tech", "community", "meetup"],
    city: "Kano",
    state: "Kano",
    venue: "https://maps.google.com/?q=Ado+Bayero+University+Kano",
    address: "Ado Bayero University, New Campus, Kano",
    capacity: 80,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1515187029135-18ee286d815b?w=1200&q=80",
    themeColor: "#1e3a8a",
  },
  {
    title: "Ibadan Writers' Circle - Open Reading Night",
    description: `An evening of stories, poetry and spoken word in the brown city.

Format:
- 3 featured readers (15 minutes each)
- Open mic slots (5 minutes, sign up at the door)
- Feedback circle for works in progress
- Book swap table — bring one, take one

Quiet listening culture. Chai and puff-puff served at the break.`,
    category: "art",
    tags: ["art", "writing", "poetry", "literature"],
    city: "Ibadan",
    state: "Oyo",
    venue: "https://maps.google.com/?q=UI+Kenneth+Dike+Library+Ibadan",
    address: "Kenneth Dike Library Lawn, University of Ibadan, Ibadan",
    capacity: 45,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=1200&q=80",
    themeColor: "#92400e",
  },
  {
    title: "Enugu Startup Weekend - 54 Hours",
    description: `Pitch an idea on Friday, launch a startup by Sunday!

How it works:
- Friday: 60-second pitches, team formation
- Saturday: build, validate, talk to customers
- Sunday: demos before a panel of judges

Mentors from the 042 tech ecosystem on site all weekend. Meals included. Prize: incubation space + ₦300,000 seed grant.`,
    category: "business",
    tags: ["business", "startup", "hackathon", "entrepreneurship"],
    city: "Enugu",
    state: "Enugu",
    venue: "https://maps.google.com/?q=Genesys+Tech+Hub+Enugu",
    address: "Genesys Tech Hub, Independence Layout, Enugu",
    capacity: 70,
    ticketType: "paid",
    ticketPrice: 7000,
    coverImage: "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=1200&q=80",
    themeColor: "#065f46",
  },
  {
    title: "Global Web3 Summit - Lagos Hub",
    description: `Join the Lagos hub of a worldwide Web3 summit, streamed live with local speakers.

Sessions:
- State of crypto adoption in Africa
- Stablecoins for cross-border payments
- Smart contract security clinic
- Regulatory roundtable with policy experts

Ticket priced in USD for international attendees; naira payment accepted at checkout equivalent. Hybrid format — hub seats limited.`,
    category: "tech",
    tags: ["tech", "web3", "blockchain", "fintech"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Eko+Convention+Centre+Lagos",
    address: "Eko Convention Centre, Victoria Island, Lagos",
    capacity: 120,
    ticketType: "paid",
    ticketPrice: 25,
    currency: "USD",
    coverImage: "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=1200&q=80",
    themeColor: "#4c1d95",
  },
  {
    title: "Lagos Fashion & Design Pop-Up Market",
    description: `Shop 40 emerging Nigerian fashion and design brands under one roof.

Highlights:
- Ready-to-wear, accessories and homeware
- Live tailor alterations on site
- Styling corner with free consultations
- Runway show at 6 PM featuring pop-up designers

Entry ticket redeemable against any purchase of ₦10,000+.`,
    category: "art",
    tags: ["art", "fashion", "design", "market"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Federal+Palace+Hotel+Lagos",
    address: "Federal Palace Hotel, Victoria Island, Lagos",
    capacity: 350,
    ticketType: "paid",
    ticketPrice: 6000,
    coverImage: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=1200&q=80",
    themeColor: "#831843",
  },
  {
    title: "Abuja Chess Club Open Tournament",
    description: `Rapid chess tournament open to all rated and unrated players.

Format:
- 6 rounds, 15+10 time control
- Swiss pairing system
- Categories: Open, U1600, and Junior (U16)
- Prizes for each category plus best upset

Boards and clocks provided. Bring your own lucky charm. FIDE-rated players welcome.`,
    category: "gaming",
    tags: ["gaming", "chess", "tournament"],
    city: "Abuja",
    state: "FCT",
    venue: "https://maps.google.com/?q=National+Stadium+Abuja",
    address: "National Stadium Conference Hall, Section 10, Abuja",
    capacity: 64,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=1200&q=80",
    themeColor: "#7f1d1d",
  },
  {
    title: "November Tech Career Fair",
    description: `Our biggest career fair of the year — 30 companies hiring across engineering, design, data and product.

What happened:
- On-the-spot interviews and CV clinics
- Portfolio reviews by senior designers
- Talks on salary negotiation and remote interviewing
- Graduate programme sign-ups

This event has concluded. Thank you to everyone who attended!`,
    category: "networking",
    tags: ["networking", "career", "jobs", "tech"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Zone+Tech+Park+Gbagada+Lagos",
    address: "Zone Tech Park, 1 Gbagada Industrial Scheme, Gbagada, Lagos",
    capacity: 200,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=1200&q=80",
    themeColor: "#1e3a8a",
    daysAgo: 21,
  },
  {
    title: "October Community Health Outreach",
    description: `Free health screening day for the community, run with volunteer doctors and nurses.

Services provided:
- Blood pressure and blood sugar checks
- Eye tests and free reading glasses
- Malaria rapid tests
- Nutrition counselling for families

This event has concluded. Results were shared privately with each participant.`,
    category: "health",
    tags: ["health", "community", "volunteer", "wellness"],
    city: "Port Harcourt",
    state: "Rivers",
    venue: "https://maps.google.com/?q=Mile+1+Market+Port+Harcourt",
    address: "Mile 1 Market Community Hall, Port Harcourt",
    capacity: 150,
    ticketType: "free",
    coverImage: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=1200&q=80",
    themeColor: "#065f46",
    daysAgo: 45,
  },
  {
    title: "Rainy Season Outdoor Concert (Cancelled)",
    description: `An open-air evening of highlife and juju classics.

Unfortunately this event was cancelled due to persistent flooding at the venue. All ticket holders are being refunded automatically within 5-7 business days.

We hope to reschedule for the dry season — follow the organizer for updates.`,
    category: "music",
    tags: ["music", "highlife", "outdoor"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Muri+Okunola+Park+Lagos",
    address: "Muri Okunola Park, Victoria Island, Lagos",
    capacity: 200,
    ticketType: "paid",
    ticketPrice: 7000,
    coverImage: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=1200&q=80",
    themeColor: "#831843",
    status: "cancelled",
  },
  {
    title: "Exclusive Founders' Dinner - Invite Only",
    description: `An intimate dinner for 12 founders building in fintech and healthtech.

Format:
- One long table, no slides, no pitches
- Chatham House rules
- Three courses by a guest chef
- A single facilitator keeping the conversation honest

Seats are extremely limited and this dinner fills up every quarter.`,
    category: "business",
    tags: ["business", "founders", "dinner", "networking"],
    city: "Lagos",
    state: "Lagos",
    venue: "https://maps.google.com/?q=Nok+by+Alara+Lagos",
    address: "Nok by Alara, 12A Akin Olugbade Street, Victoria Island, Lagos",
    capacity: 12,
    ticketType: "paid",
    ticketPrice: 30000,
    coverImage: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=1200&q=80",
    themeColor: "#7f1d1d",
    soldOut: true,
  },
];

// Helper functions
function getRandomFutureDate(minDays = 7, maxDays = 90): number {
  const now = Date.now();
  const randomDays = Math.floor(Math.random() * (maxDays - minDays) + minDays);
  return now + randomDays * 24 * 60 * 60 * 1000;
}

function getEventEndTime(startTime: number): number {
  const durationHours = Math.floor(Math.random() * 3) + 2;
  return startTime + durationHours * 60 * 60 * 1000;
}

function generateSlug(title: string): string {
  const uniqueId = Math.random().toString(36).slice(2, 7);
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
    
  return `${cleanTitle}-${Date.now()}-${uniqueId}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const SEED_ATTENDEE_NAMES = [
  "Adaeze Okafor",
  "Chinedu Eze",
  "Fatima Bello",
  "Tunde Bakare",
  "Ngozi Nwosu",
  "Emeka Obi",
  "Aisha Mohammed",
  "Segun Adeyemi",
  "Blessing Effiong",
  "Ibrahim Musa",
  "Chinelo Umeh",
  "David Olatunji",
  "Zainab Sani",
  "Kelechi Nnamdi",
  "Yetunde Coker",
];

const HOUR_MS = 60 * 60 * 1000;

async function ensureSeedUser(
  ctx: MutationCtx,
  tokenIdentifier: string,
  fields: {
    name: string;
    email: string;
    role?: "user" | "admin" | "super_admin";
    banned?: boolean;
  }
): Promise<Doc<"users">> {
  const existing = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
    .first();
  if (existing) return existing;

  const id = await ctx.db.insert("users", {
    ...fields,
    tokenIdentifier,
    hasCompletedOnboarding: true,
    location: { city: "Lagos", state: "Lagos", country: "Nigeria" },
    freeEventsCreated: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  const user = await ctx.db.get(id);
  if (!user) throw new Error(`Failed to create seed user ${tokenIdentifier}`);
  return user;
}

interface SeededEventRef {
  eventId: Id<"events">;
  title: string;
  status: "published" | "cancelled";
}

// Seeds every table the admin console reads: invites, audit trail, feedback,
// announcements, email log, cron heartbeats, rate limits, verification queue,
// platform settings, and staff/banned users. Skips if already seeded.
async function seedAdminData(
  ctx: MutationCtx,
  now: number,
  attendees: Doc<"users">[],
  seededEvents: SeededEventRef[],
  organizer: Doc<"users">
) {
  const marker = await ctx.db
    .query("adminInvites")
    .withIndex("by_inviteCode", (q) => q.eq("inviteCode", "SEED-PENDING-001"))
    .first();
  if (marker) return { skipped: true };

  const admin = await ensureSeedUser(ctx, "seed-admin-token", {
    name: "Ada Admin",
    email: "admin@seed.ivent.dev",
    role: "admin",
  });
  const superAdmin = await ensureSeedUser(ctx, "seed-superadmin-token", {
    name: "Sade Super",
    email: "superadmin@seed.ivent.dev",
    role: "super_admin",
  });
  const bannedUser = await ensureSeedUser(ctx, "seed-banned-token", {
    name: "Banned Bob",
    email: "banned@seed.ivent.dev",
    role: "user",
    banned: true,
  });
  const pendingOrg1 = await ensureSeedUser(ctx, "seed-organizer-1", {
    name: "Chidi Events",
    email: "chidi@seed.ivent.dev",
  });
  const pendingOrg2 = await ensureSeedUser(ctx, "seed-organizer-2", {
    name: "Amara Shows",
    email: "amara@seed.ivent.dev",
  });
  const rejectedOrg = await ensureSeedUser(ctx, "seed-organizer-3", {
    name: "Rita Rejected",
    email: "rita@seed.ivent.dev",
  });

  const firstEvent = seededEvents[0];
  const cancelledEvent = seededEvents.find((e) => e.status === "cancelled");

  // Admin invites in every lifecycle state
  const invites: {
    email: string;
    inviteCode: string;
    status: "pending" | "accepted" | "expired" | "revoked";
    createdAt: number;
    expiresAt: number;
    acceptedBy?: Id<"users">;
    acceptedAt?: number;
    revokedBy?: Id<"users">;
    revokedAt?: number;
  }[] = [
    {
      email: "newadmin@example.com",
      inviteCode: "SEED-PENDING-001",
      status: "pending",
      createdAt: now - 2 * DAY_MS,
      expiresAt: now + 5 * DAY_MS,
    },
    {
      email: "expiring@example.com",
      inviteCode: "SEED-PENDING-002",
      status: "pending",
      createdAt: now - 6 * DAY_MS,
      expiresAt: now + 1 * DAY_MS,
    },
    {
      email: pendingOrg1.email,
      inviteCode: "SEED-ACCEPTED-001",
      status: "accepted",
      createdAt: now - 12 * DAY_MS,
      expiresAt: now - 5 * DAY_MS,
      acceptedBy: pendingOrg1._id,
      acceptedAt: now - 10 * DAY_MS,
    },
    {
      email: "stale@example.com",
      inviteCode: "SEED-EXPIRED-001",
      status: "expired",
      createdAt: now - 9 * DAY_MS,
      expiresAt: now - 2 * DAY_MS,
    },
    {
      email: "revoked@example.com",
      inviteCode: "SEED-REVOKED-001",
      status: "revoked",
      createdAt: now - 5 * DAY_MS,
      expiresAt: now + 2 * DAY_MS,
      revokedBy: admin._id,
      revokedAt: now - 3 * DAY_MS,
    },
  ];
  for (const invite of invites) {
    await ctx.db.insert("adminInvites", { ...invite, createdBy: admin._id });
  }

  // Verification queue: two pending, one rejected, one approved history
  const verificationSeeds: {
    user: Doc<"users">;
    slug: string;
    bio: string;
    profileStatus: "pending" | "rejected";
    requestStatus: "pending" | "rejected";
    legalName: string;
    businessEmail: string;
    submittedAt: number;
    decisionReason?: string;
  }[] = [
    {
      user: pendingOrg1,
      slug: "chidi-events",
      bio: "Conference and meetup organizer in Lagos.",
      profileStatus: "pending",
      requestStatus: "pending",
      legalName: "Chidi Events Ltd",
      businessEmail: "hello@chidievents.ng",
      submittedAt: now - 2 * DAY_MS,
    },
    {
      user: pendingOrg2,
      slug: "amara-shows",
      bio: "Live music and festival promoter.",
      profileStatus: "pending",
      requestStatus: "pending",
      legalName: "Amara Shows Enterprises",
      businessEmail: "bookings@amarashows.com",
      submittedAt: now - 6 * DAY_MS,
    },
    {
      user: rejectedOrg,
      slug: "rita-rejected",
      bio: "Pop-up events and markets.",
      profileStatus: "rejected",
      requestStatus: "rejected",
      legalName: "Rita Pop-Up Ventures",
      businessEmail: "rita@ritapopups.example",
      submittedAt: now - 15 * DAY_MS,
      decisionReason: "Could not verify business registration.",
    },
  ];

  for (const seed of verificationSeeds) {
    let profile = await ctx.db
      .query("organizerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", seed.user._id))
      .first();
    if (!profile) {
      const profileId = await ctx.db.insert("organizerProfiles", {
        userId: seed.user._id,
        slug: seed.slug,
        displayName: seed.user.name,
        bio: seed.bio,
        isPublished: true,
        publishedAt: seed.submittedAt,
        verificationStatus: seed.profileStatus,
        createdAt: seed.submittedAt,
        updatedAt: seed.submittedAt,
      });
      profile = await ctx.db.get(profileId);
    }
    if (!profile) continue;

    await ctx.db.insert("organizerVerificationRequests", {
      profileId: profile._id,
      userId: seed.user._id,
      legalName: seed.legalName,
      businessEmail: seed.businessEmail,
      evidenceNote: "CAC registration certificate and past event photos attached via email.",
      status: seed.requestStatus,
      submittedAt: seed.submittedAt,
      reviewedAt: seed.requestStatus === "rejected" ? now - 12 * DAY_MS : undefined,
      reviewedBy: seed.requestStatus === "rejected" ? admin._id : undefined,
      decisionReason: seed.decisionReason,
    });
  }

  const organizerProfile = await ctx.db
    .query("organizerProfiles")
    .withIndex("by_user", (q) => q.eq("userId", organizer._id))
    .first();
  if (organizerProfile) {
    await ctx.db.insert("organizerVerificationRequests", {
      profileId: organizerProfile._id,
      userId: organizer._id,
      legalName: "EventHub Team",
      businessEmail: "organizer@eventhub.com",
      evidenceNote: "Long-running community organizer with 30+ past events.",
      status: "approved",
      submittedAt: now - 35 * DAY_MS,
      reviewedAt: now - 30 * DAY_MS,
      reviewedBy: admin._id,
    });
  }

  // Audit trail spread over the last two weeks
  const auditSeeds: {
    action:
      | "invite.created"
      | "invite.revoked"
      | "user.banned"
      | "user.role_changed"
      | "event.cancelled"
      | "registration.cancelled"
      | "announcement.sent"
      | "feedback.updated"
      | "settings.updated"
      | "export.generated"
      | "organizer.verification_submitted"
      | "organizer.verification_rejected";
    targetType:
      | "invite"
      | "user"
      | "event"
      | "registration"
      | "announcement"
      | "feedback"
      | "settings"
      | "export"
      | "organizer";
    targetId: string;
    targetLabel: string;
    createdAt: number;
    actor?: Doc<"users">;
  }[] = [
    { action: "invite.created", targetType: "invite", targetId: "seed", targetLabel: "newadmin@example.com", createdAt: now - 2 * DAY_MS },
    { action: "invite.created", targetType: "invite", targetId: "seed", targetLabel: "expiring@example.com", createdAt: now - 6 * DAY_MS },
    { action: "invite.revoked", targetType: "invite", targetId: "seed", targetLabel: "revoked@example.com", createdAt: now - 3 * DAY_MS },
    { action: "user.banned", targetType: "user", targetId: bannedUser._id, targetLabel: bannedUser.email, createdAt: now - 4 * DAY_MS },
    { action: "user.role_changed", targetType: "user", targetId: admin._id, targetLabel: admin.email, createdAt: now - 14 * DAY_MS, actor: superAdmin },
    { action: "event.cancelled", targetType: "event", targetId: cancelledEvent?.eventId ?? "seed", targetLabel: cancelledEvent?.title ?? "Rainy Season Outdoor Concert", createdAt: now - 3 * DAY_MS },
    { action: "registration.cancelled", targetType: "registration", targetId: "seed", targetLabel: attendees[0]?.email ?? "attendee", createdAt: now - 1 * DAY_MS },
    { action: "announcement.sent", targetType: "announcement", targetId: "seed", targetLabel: "Welcome to the new Ivent!", createdAt: now - 8 * DAY_MS },
    { action: "feedback.updated", targetType: "feedback", targetId: "seed", targetLabel: "QR scanner slow on Android", createdAt: now - 1 * DAY_MS },
    { action: "settings.updated", targetType: "settings", targetId: "global", targetLabel: "Platform settings", createdAt: now - 7 * DAY_MS, actor: superAdmin },
    { action: "export.generated", targetType: "export", targetId: firstEvent?.eventId ?? "seed", targetLabel: firstEvent?.title ?? "Event export", createdAt: now - 5 * HOUR_MS },
    { action: "organizer.verification_submitted", targetType: "organizer", targetId: pendingOrg1._id, targetLabel: pendingOrg1.name, createdAt: now - 2 * DAY_MS, actor: pendingOrg1 },
    { action: "organizer.verification_rejected", targetType: "organizer", targetId: rejectedOrg._id, targetLabel: rejectedOrg.name, createdAt: now - 12 * DAY_MS },
  ];
  for (const entry of auditSeeds) {
    const actor = entry.actor ?? admin;
    await ctx.db.insert("auditLogs", {
      actorId: actor._id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      targetLabel: entry.targetLabel,
      createdAt: entry.createdAt,
    });
  }

  // Feedback inbox: mixed types, statuses and priorities
  const feedbackSeeds: {
    type: "bug" | "feature" | "abuse" | "other";
    status: "open" | "in_review" | "resolved" | "dismissed";
    priority: "low" | "normal" | "high";
    message: string;
    user: Doc<"users">;
    createdAt: number;
    withNote?: boolean;
    resolved?: boolean;
  }[] = [
    { type: "bug", status: "open", priority: "high", message: "QR scanner modal freezes on Android Chrome when the camera permission is denied.", user: attendees[0], createdAt: now - 1 * DAY_MS },
    { type: "bug", status: "in_review", priority: "normal", message: "Event cover image occasionally fails to load on the explore page.", user: attendees[1], createdAt: now - 3 * DAY_MS, withNote: true },
    { type: "feature", status: "open", priority: "normal", message: "Please add Apple/Google wallet support for tickets.", user: attendees[2], createdAt: now - 4 * DAY_MS },
    { type: "abuse", status: "in_review", priority: "high", message: "Spam registrations with disposable emails on the food festival.", user: attendees[3], createdAt: now - 2 * DAY_MS, withNote: true },
    { type: "other", status: "resolved", priority: "low", message: "How do I transfer my ticket to a friend?", user: attendees[4], createdAt: now - 10 * DAY_MS, resolved: true },
    { type: "feature", status: "dismissed", priority: "low", message: "Add a dark-light theme toggle (duplicate of existing request).", user: attendees[5], createdAt: now - 12 * DAY_MS },
  ];
  for (const seed of feedbackSeeds) {
    await ctx.db.insert("feedback", {
      type: seed.type,
      eventId: seed.type === "abuse" ? firstEvent?.eventId : undefined,
      userId: seed.user._id,
      userEmail: seed.user.email,
      message: seed.message,
      status: seed.status,
      priority: seed.priority,
      adminNotes: seed.withNote
        ? [
            {
              authorId: admin._id,
              authorName: admin.name,
              body: "Reproduced on staging; investigating.",
              createdAt: seed.createdAt + 2 * HOUR_MS,
            },
          ]
        : [],
      createdAt: seed.createdAt,
      updatedAt: seed.createdAt + 2 * HOUR_MS,
      resolvedBy: seed.resolved ? admin._id : undefined,
      resolvedAt: seed.resolved ? seed.createdAt + 1 * DAY_MS : undefined,
    });
  }

  // Announcements: sent, partial and draft, with per-recipient deliveries
  const announcementId = await ctx.db.insert("announcements", {
    subject: "Welcome to the new Ivent!",
    body: "We have refreshed the platform. Explore events, register in seconds and manage your tickets from any device.",
    audienceType: "all",
    recipientCount: attendees.length,
    sentCount: attendees.length,
    failedCount: 0,
    status: "sent",
    createdBy: admin._id,
    createdAt: now - 8 * DAY_MS,
    sentAt: now - 8 * DAY_MS + 5 * 60 * 1000,
  });
  for (const attendee of attendees) {
    await ctx.db.insert("announcementDeliveries", {
      announcementId,
      email: attendee.email,
      status: "sent",
      createdAt: now - 8 * DAY_MS + 5 * 60 * 1000,
    });
  }

  const partialId = await ctx.db.insert("announcements", {
    subject: "Scheduled maintenance this weekend",
    body: "Ivent will be read-only on Saturday between 2 AM and 4 AM WAT while we upgrade the database.",
    audienceType: "organizers",
    recipientCount: 4,
    sentCount: 3,
    failedCount: 1,
    status: "partial",
    createdBy: admin._id,
    createdAt: now - 2 * DAY_MS,
    sentAt: now - 2 * DAY_MS + 3 * 60 * 1000,
  });
  for (const [index, user] of [organizer, pendingOrg1, pendingOrg2, rejectedOrg].entries()) {
    await ctx.db.insert("announcementDeliveries", {
      announcementId: partialId,
      email: user.email,
      status: index === 3 ? "failed" : "sent",
      error: index === 3 ? "Mailtrap SMTP send failed: mailbox unavailable" : undefined,
      createdAt: now - 2 * DAY_MS + 3 * 60 * 1000,
    });
  }

  await ctx.db.insert("announcements", {
    subject: "Holiday event roundup (draft)",
    body: "Draft: highlight the top 10 events of the season. Pending review before sending.",
    audienceType: "all",
    recipientCount: 0,
    sentCount: 0,
    failedCount: 0,
    status: "draft",
    createdBy: admin._id,
    createdAt: now - 6 * HOUR_MS,
  });

  // Email log: every template, plus failures and queued items for the action queue
  const emailSeeds: {
    template:
      | "invite"
      | "announcement"
      | "registration_confirmation"
      | "team_invite"
      | "reminder_24h"
      | "post_event_thankyou"
      | "feedback_request"
      | "reschedule_notice"
      | "event_cancelled";
    recipient: string;
    status: "sent" | "failed" | "queued";
    createdAt: number;
    error?: string;
  }[] = [
    { template: "registration_confirmation", recipient: attendees[0].email, status: "sent", createdAt: now - 2 * HOUR_MS },
    { template: "registration_confirmation", recipient: attendees[1].email, status: "sent", createdAt: now - 5 * HOUR_MS },
    { template: "registration_confirmation", recipient: attendees[2].email, status: "sent", createdAt: now - 20 * HOUR_MS },
    { template: "registration_confirmation", recipient: attendees[3].email, status: "failed", createdAt: now - 3 * HOUR_MS, error: "Mailtrap SMTP send failed: connection timeout" },
    { template: "reminder_24h", recipient: attendees[4].email, status: "sent", createdAt: now - 10 * HOUR_MS },
    { template: "reminder_24h", recipient: attendees[5].email, status: "queued", createdAt: now - 30 * 60 * 1000 },
    { template: "post_event_thankyou", recipient: attendees[6].email, status: "sent", createdAt: now - 18 * DAY_MS },
    { template: "feedback_request", recipient: attendees[7].email, status: "sent", createdAt: now - 17 * DAY_MS },
    { template: "event_cancelled", recipient: attendees[8].email, status: "sent", createdAt: now - 3 * DAY_MS },
    { template: "event_cancelled", recipient: attendees[9].email, status: "failed", createdAt: now - 3 * DAY_MS, error: "Mailtrap SMTP send failed: mailbox unavailable" },
    { template: "reschedule_notice", recipient: attendees[10].email, status: "sent", createdAt: now - 6 * DAY_MS },
    { template: "invite", recipient: "newadmin@example.com", status: "sent", createdAt: now - 2 * DAY_MS },
    { template: "team_invite", recipient: pendingOrg1.email, status: "sent", createdAt: now - 4 * DAY_MS },
    { template: "announcement", recipient: attendees[11].email, status: "sent", createdAt: now - 8 * DAY_MS },
    { template: "announcement", recipient: attendees[12].email, status: "queued", createdAt: now - 45 * 60 * 1000 },
  ];
  for (const email of emailSeeds) {
    await ctx.db.insert("emailEvents", email);
  }

  // Cron heartbeats (fresh, so the health panel shows green)
  const cronSeeds = [
    { name: "markExpiredInvites", lastRunAt: now - 30 * 60 * 1000, processed: 1 },
    { name: "lifecycleReminderSweep", lastRunAt: now - 15 * 60 * 1000, processed: 4 },
    { name: "lifecycleFollowUpSweep", lastRunAt: now - 15 * 60 * 1000, processed: 2 },
  ];
  for (const cron of cronSeeds) {
    await ctx.db.insert("cronRuns", { ...cron, status: "success" });
  }

  // Rate-limit rejections within the last 24h
  const buckets = ["adminSearch", "analytics", "adminExport", "feedbackWrite"];
  for (let i = 0; i < 8; i++) {
    await ctx.db.insert("rateLimitRejections", {
      bucket: buckets[i % buckets.length],
      createdAt: now - (i + 1) * 2 * HOUR_MS,
    });
  }

  // Platform settings singleton
  const existingSettings = await ctx.db
    .query("platformSettings")
    .withIndex("by_key", (q) => q.eq("key", "global"))
    .first();
  if (!existingSettings) {
    await ctx.db.insert("platformSettings", {
      key: "global",
      defaultCountry: "Nigeria",
      defaultCurrency: "NGN",
      defaultTimezone: "Africa/Lagos",
      maintenanceMode: false,
      featureFlags: {
        commandPalette: true,
        reports: true,
        broadcasts: true,
        feedbackInbox: true,
        systemHealth: true,
      },
      updatedBy: superAdmin._id,
      updatedAt: now - 7 * DAY_MS,
    });
  }

  return { skipped: false };
}

// RUN THIS DIRECTLY FROM CONVEX DASHBOARD
// Go to Dashboard > Functions > seed:run > Run
export const run = internalMutation({
  handler: async (ctx) => {
    const now = Date.now();

    // 1. Fetch or create a fallback organizer user
    let organizer = await ctx.db.query("users").first();

    if (!organizer) {
      const organizerId = await ctx.db.insert("users", {
        email: "organizer@eventhub.com",
        tokenIdentifier: "seed-user-token",
        name: "EventHub Team",
        hasCompletedOnboarding: true,
        location: {
          city: "Port Harcourt",
          state: "Rivers",
          country: "Nigeria",
        },
        interests: ["tech", "music", "business"],
        freeEventsCreated: 0,
        createdAt: now,
        updatedAt: now,
      });
      organizer = await ctx.db.get(organizerId);
    }

    if (!organizer) {
      throw new Error("Failed to initialize or retrieve seeding organizer.");
    }

    // 2. Seed attendee users (reused across runs via their token identifier)
    const attendees: Doc<"users">[] = [];
    for (const [index, name] of SEED_ATTENDEE_NAMES.entries()) {
      const tokenIdentifier = `seed-attendee-${index + 1}`;
      let attendee = await ctx.db
        .query("users")
        .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
        .first();

      if (!attendee) {
        const attendeeId = await ctx.db.insert("users", {
          email: `attendee${index + 1}@seed.ivent.dev`,
          tokenIdentifier,
          name,
          hasCompletedOnboarding: true,
          location: { city: "Lagos", state: "Lagos", country: "Nigeria" },
          interests: ["tech", "music", "food"],
          freeEventsCreated: 0,
          createdAt: now,
          updatedAt: now,
        });
        attendee = await ctx.db.get(attendeeId);
      }

      if (attendee) attendees.push(attendee);
    }

    // 3. Give the seed organizer a published, verified public profile
    if (organizer.tokenIdentifier === "seed-user-token") {
      const existingProfile = await ctx.db
        .query("organizerProfiles")
        .withIndex("by_user", (q) => q.eq("userId", organizer._id))
        .first();

      if (!existingProfile) {
        await ctx.db.insert("organizerProfiles", {
          userId: organizer._id,
          slug: "eventhub-team",
          displayName: "EventHub Team",
          bio: "Community events across Nigeria - tech, music, food and everything in between.",
          location: { city: "Port Harcourt", country: "Nigeria" },
          contactEmail: "organizer@eventhub.com",
          isPublished: true,
          publishedAt: now,
          verificationStatus: "verified",
          verifiedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    // 4. Insert events with real registrations so counts match the source of truth
    let registrationTotal = 0;

    const seededEvents: SeededEventRef[] = await Promise.all(
      SAMPLE_EVENTS.map(async (eventData) => {
        const startDate = eventData.daysAgo
          ? now - eventData.daysAgo * DAY_MS
          : getRandomFutureDate();
        const endDate = getEventEndTime(startDate);
        const isPast = startDate < now;

        const eventId = await ctx.db.insert("events", {
          title: eventData.title,
          description: eventData.description,
          category: eventData.category,
          tags: eventData.tags,
          city: eventData.city,
          state: eventData.state,
          venue: eventData.venue,
          address: eventData.address,
          capacity: eventData.capacity,
          ticketType: eventData.ticketType,
          ticketPrice: eventData.ticketPrice,
          coverImage: eventData.coverImage,
          themeColor: eventData.themeColor,
          sponsors: eventData.sponsors,
          registrationQuestions: eventData.registrationQuestions,
          slug: generateSlug(eventData.title),
          organizerId: organizer._id,
          organizerName: organizer.name,
          startDate,
          endDate,
          timezone: "Africa/Lagos",
          locationType: eventData.locationType ?? "physical",
          country: "Nigeria",
          currency: eventData.currency ?? "NGN",
          status: eventData.status ?? "published",
          cancelledAt:
            eventData.status === "cancelled" ? now - 3 * DAY_MS : undefined,
          registrationCount: 0,
          createdAt: now,
          updatedAt: now,
        });

        const pool = [...attendees].sort(() => Math.random() - 0.5);
        const maxCount = Math.min(pool.length, eventData.capacity);
        const target = eventData.soldOut
          ? maxCount
          : Math.max(3, Math.floor(Math.random() * maxCount) + 1);
        const chosen = pool.slice(0, target);

        let confirmed = 0;
        for (const attendee of chosen) {
          const cancelled = !eventData.soldOut && Math.random() < 0.1;
          const checkedIn = isPast && !cancelled && Math.random() < 0.8;

          await ctx.db.insert("registrations", {
            eventId,
            userId: attendee._id,
            attendeeName: attendee.name,
            attendeeEmail: attendee.email,
            qrCode: `EVT-${now}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            checkedIn,
            checkedInAt: checkedIn ? startDate + 15 * 60 * 1000 : undefined,
            status: cancelled ? "cancelled" : "confirmed",
            answers: eventData.registrationQuestions?.map((question) => ({
              questionId: question.questionId,
              values: question.options?.length
                ? [question.options[0]]
                : ["Vegetarian"],
            })),
            registeredAt: isPast
              ? startDate - (1 + Math.floor(Math.random() * 14)) * DAY_MS
              : now - (1 + Math.floor(Math.random() * 20)) * DAY_MS,
          });

          if (!cancelled) confirmed++;
        }

        await ctx.db.patch(eventId, { registrationCount: confirmed });
        registrationTotal += chosen.length;

        return {
          eventId,
          title: eventData.title,
          status: eventData.status ?? ("published" as const),
        };
      })
    );

    // 5. Fill every admin console table (invites, audit, feedback, health, ...)
    const adminResult = await seedAdminData(
      ctx,
      now,
      attendees,
      seededEvents,
      organizer
    );

    console.log(
      `✅ Seeded ${SAMPLE_EVENTS.length} events, ${attendees.length} attendees, ${registrationTotal} registrations!`
    );
    return {
      success: true,
      events: SAMPLE_EVENTS.length,
      attendees: attendees.length,
      registrations: registrationTotal,
      adminData: adminResult.skipped ? "already seeded" : "seeded",
    };
  },
});

// Optional: Clear all events, their registrations, and seed-only users/profiles
export const clear = internalMutation({
  handler: async (ctx) => {
    const events = await ctx.db.query("events").collect();

    await Promise.all(
      events.map(async (event) => {
        const registrations = await ctx.db
          .query("registrations")
          .withIndex("by_event", (q) => q.eq("eventId", event._id))
          .collect();

        await Promise.all(registrations.map((reg) => ctx.db.delete(reg._id)));
        await ctx.db.delete(event._id);
      })
    );

    const users = await ctx.db.query("users").collect();
    const seedUsers = users.filter(
      (user) =>
        user.tokenIdentifier.startsWith("seed-") &&
        user.tokenIdentifier !== "seed-user-token"
    );

    // Seed organizers' public profiles and verification requests
    for (const user of [...seedUsers, ...users.filter((u) => u.tokenIdentifier === "seed-user-token")]) {
      const profile = await ctx.db
        .query("organizerProfiles")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .first();
      if (profile) await ctx.db.delete(profile._id);

      const requests = await ctx.db
        .query("organizerVerificationRequests")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .collect();
      await Promise.all(requests.map((request) => ctx.db.delete(request._id)));
    }

    await Promise.all(seedUsers.map((user) => ctx.db.delete(user._id)));

    // Admin operational data (dev reset — wipes these tables entirely)
    const adminTables = [
      "adminInvites",
      "auditLogs",
      "feedback",
      "announcements",
      "announcementDeliveries",
      "emailEvents",
      "cronRuns",
      "rateLimitRejections",
    ] as const;
    for (const table of adminTables) {
      const rows = await ctx.db.query(table).collect();
      await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
    }

    console.log(
      `🗑️ Cleared ${events.length} events, ${seedUsers.length} seed users and admin data.`
    );
    return {
      success: true,
      deletedEvents: events.length,
      deletedSeedUsers: seedUsers.length,
    };
  },
});