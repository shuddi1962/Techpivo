// TechPivo Market — real category tree (CJDropshipping-aligned)
// Top-level departments + subcategories + leaf items, cleaned & deduped.
// Slugs are stable and used for affiliate_products.category_slug + CJ mapping.

export interface MarketLeaf {
  name: string
  slug: string
  /** Optional category description rendered on the storefront leaf page. */
  description?: string | null
  /** Optional SEO title for the leaf page. */
  meta_title?: string | null
  /** Optional SEO meta description for the leaf page. */
  meta_description?: string | null
}

export interface MarketSub {
  name: string
  slug: string
  image?: string
  items: MarketLeaf[]
  /** Optional subcategory description. */
  description?: string | null
  /** Optional SEO title for the subcategory page. */
  meta_title?: string | null
  /** Optional SEO meta description for the subcategory page. */
  meta_description?: string | null
}

export interface MarketDepartment {
  name: string
  slug: string
  icon: string
  image: string
  subs: MarketSub[]
  banner_image?: string
  banner_headline?: string
  banner_description?: string
  /** Optional department description. */
  description?: string | null
  /** Optional SEO title for the department page. */
  meta_title?: string | null
  /** Optional SEO meta description for the department page. */
  meta_description?: string | null
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)

const leaf = (names: string[]): MarketLeaf[] => {
  const seen = new Set<string>()
  const out: MarketLeaf[] = []
  for (const name of names) {
    const slug = slugify(name)
    if (!slug || seen.has(slug)) continue
    seen.add(slug)
    out.push({ name, slug })
  }
  return out
}

export const px = (id: number, w = 800) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`

export const MARKET_DEPARTMENTS: MarketDepartment[] = [
  {
    name: "Women's Clothing",
    slug: "womens-clothing",
    icon: "Shirt",
    image: px(3184291, 600),
    subs: [
      {
        name: "Tops & Sets",
        image: px(3184291, 600),
        slug: "tops-sets",
        items: [{ name: "Lady Dresses", slug: "lady-dresses" }, { name: "Suits & Sets", slug: "suits-sets" }, { name: "Sweaters", slug: "sweaters" }, { name: "Blouses & Shirts", slug: "blouses-shirts" }, { name: "Women's Short-Sleeved Shirts", slug: "women-s-short-sleeved-shirts" }, { name: "Rompers", slug: "rompers" }, { name: "Woman Hoodies & Sweatshirts", slug: "woman-hoodies-sweatshirts" }, { name: "Women's Camis", slug: "women-s-camis" }, { name: "Women's Long-Sleeved Shirts", slug: "women-s-long-sleeved-shirts" }, { name: "Jumpsuits", slug: "jumpsuits" }, { name: "Women's Vests", slug: "women-s-vests" }, { name: "Ladies Short Sleeve", slug: "ladies-short-sleeve" }, { name: "Women's Activewear Sets", slug: "women-s-activewear-sets" }],
      },
      {
        name: "Outerwear & Jackets",
        image: px(3184291, 600),
        slug: "outerwear-jackets",
        items: [{ name: "Blazers", slug: "blazers" }, { name: "Basic Jacket", slug: "basic-jacket" }, { name: "Woman Trench", slug: "woman-trench" }, { name: "Women's Padded Jackets", slug: "women-s-padded-jackets" }, { name: "Leather & Suede", slug: "leather-suede" }, { name: "Wool & Blend", slug: "wool-blend" }, { name: "Real Fur", slug: "real-fur" }, { name: "Women's Outerwear", slug: "women-s-outerwear" }],
      },
      {
        name: "Accessories",
        image: px(3184291, 600),
        slug: "accessories",
        items: [{ name: "Woman Socks", slug: "woman-socks" }, { name: "Woman Hats & Caps", slug: "woman-hats-caps" }, { name: "Belts & Cummerbunds", slug: "belts-cummerbunds" }, { name: "Woman Gloves & Mittens", slug: "woman-gloves-mittens" }, { name: "Scarves & Wraps", slug: "scarves-wraps" }, { name: "Face Masks", slug: "face-masks-womens" }],
      },
      {
        name: "Bottoms",
        image: px(3184291, 600),
        slug: "bottoms",
        items: [{ name: "Wide Leg Pants", slug: "wide-leg-pants" }, { name: "Woman Jeans", slug: "woman-jeans" }, { name: "Skirts", slug: "skirts" }, { name: "Woman Shorts", slug: "woman-shorts" }, { name: "Pants & Capris", slug: "pants-capris" }, { name: "Leggings", slug: "leggings" }],
      },
      {
        name: "Weddings & Events",
        image: px(3184291, 600),
        slug: "weddings-events",
        items: [{ name: "Evening Dresses", slug: "evening-dresses" }, { name: "Wedding Dresses", slug: "wedding-dresses" }, { name: "Prom Dresses", slug: "prom-dresses" }, { name: "Bridesmaid Dresses", slug: "bridesmaid-dresses" }, { name: "Flower Girl Dresses", slug: "flower-girl-dresses" }, { name: "Cocktail Dresses", slug: "cocktail-dresses" }],
      },
      {
        name: "Couple &Parent-Child Clothing",
        image: px(3184291, 600),
        slug: "couple-parent-child-clothing",
        items: [{ name: "Couple &Parent-Child Suits", slug: "couple-parent-child-suits" }, { name: "Couple &Parent-Child Short-Sleeves", slug: "couple-parent-child-short-sleeves" }],
      },
    ],
  },
  {
    name: "Men's Clothing",
    slug: "mens-clothing",
    icon: "Shirt",
    image: px(3184465, 600),
    subs: [
      {
        name: "T-Shirts",
        image: px(3184465, 600),
        slug: "t-shirts",
        items: [{ name: "Print", slug: "print" }, { name: "Solid", slug: "solid" }, { name: "Men's Long-Sleeved", slug: "men-s-long-sleeved" }, { name: "Geometric", slug: "geometric" }, { name: "Striped", slug: "striped" }, { name: "3D", slug: "3d" }],
      },
      {
        name: "Outerwear & Jackets",
        image: px(3184465, 600),
        slug: "outerwear-jackets-mens",
        items: [{ name: "Suits & Blazer", slug: "suits-blazer" }, { name: "Men's Shirts", slug: "men-s-shirts" }, { name: "Men's Sweaters", slug: "men-s-sweaters" }, { name: "Man Hoodies & Sweatshirts", slug: "man-hoodies-sweatshirts" }, { name: "Men's Jackets", slug: "men-s-jackets" }, { name: "Genuine Leather", slug: "genuine-leather" }, { name: "Down Jackets", slug: "down-jackets" }, { name: "Man Trench", slug: "man-trench" }, { name: "Wool & Blends", slug: "wool-blends" }, { name: "Men's Suits", slug: "men-s-suits" }, { name: "Parkas", slug: "parkas" }],
      },
      {
        name: "Bottoms",
        image: px(3184465, 600),
        slug: "bottoms-mens",
        items: [{ name: "Casual Pants", slug: "casual-pants" }, { name: "Man Shorts", slug: "man-shorts" }, { name: "Man Jeans", slug: "man-jeans" }, { name: "Sweatpants", slug: "sweatpants" }, { name: "Cargo Pants", slug: "cargo-pants" }, { name: "Pajama Sets", slug: "pajama-sets" }, { name: "Harem Pants", slug: "harem-pants" }],
      },
      {
        name: "Accessories",
        image: px(3184465, 600),
        slug: "accessories-mens",
        items: [{ name: "Belts", slug: "belts" }, { name: "Socks", slug: "socks" }, { name: "Man Gloves & Mittens", slug: "man-gloves-mittens" }, { name: "Scarves", slug: "scarves" }, { name: "Men's Ties", slug: "men-s-ties" }, { name: "Skullies & Beanies", slug: "skullies-beanies" }],
      },
      {
        name: "Underwear & Loungewear",
        image: px(3184465, 600),
        slug: "underwear-loungewear",
        items: [{ name: "Boxers", slug: "boxers" }, { name: "Long Johns", slug: "long-johns" }, { name: "Man Pajama Sets", slug: "man-pajama-sets" }, { name: "Shorts", slug: "shorts" }, { name: "Briefs", slug: "briefs" }, { name: "Men's Sleep & Lounge", slug: "men-s-sleep-lounge" }, { name: "Robes", slug: "robes" }],
      },
      {
        name: "Hats & Caps",
        image: px(3184465, 600),
        slug: "hats-caps",
        items: [{ name: "Baseball Caps", slug: "baseball-caps" }, { name: "Fedoras", slug: "fedoras" }, { name: "Berets", slug: "berets" }, { name: "Bomber Hats", slug: "bomber-hats" }],
      },
    ],
  },
  {
    name: "Jewelry & Watches",
    slug: "watches-jewelry",
    icon: "Clock",
    image: px(1485343, 600),
    subs: [
      {
        name: "Fashion Jewelry",
        image: px(1485343, 600),
        slug: "fashion-jewelry",
        items: [{ name: "Rings", slug: "rings-3a6058" }, { name: "Necklace & Pendants", slug: "necklace-pendants" }, { name: "Earrings", slug: "earrings-76c5e9" }, { name: "Bracelets & Bangles", slug: "bracelets-bangles" }, { name: "Body Jewelry", slug: "body-jewelry" }, { name: "Keychains", slug: "keychains" }, { name: "Fashion Jewelry Sets", slug: "fashion-jewelry-sets" }, { name: "Brooches", slug: "brooches" }, { name: "Men's Cuff Links", slug: "men-s-cuff-links" }, { name: "Charms", slug: "charms" }],
      },
      {
        name: "Women's Watches",
        image: px(1485343, 600),
        slug: "women-s-watches-14fd1f",
        items: [{ name: "Creative Watches", slug: "creative-watches" }, { name: "Women's Bracelet Watches", slug: "women-s-bracelet-watches" }, { name: "Dress Watches", slug: "dress-watches" }, { name: "Lovers' Watches", slug: "lovers-watches" }, { name: "Children's Watches", slug: "children-s-watches" }, { name: "Women Sports Watches", slug: "women-sports-watches" }],
      },
      {
        name: "Men's Watches",
        image: px(1485343, 600),
        slug: "men-s-watches-d2ce5e",
        items: [{ name: "Men Sports Watches", slug: "men-sports-watches" }, { name: "Digital Watches", slug: "digital-watches" }, { name: "Quartz Watches", slug: "quartz-watches" }, { name: "Mechanical Watches", slug: "mechanical-watches" }, { name: "Dual Display Watches", slug: "dual-display-watches" }],
      },
      {
        name: "Fine Jewelry",
        image: px(1485343, 600),
        slug: "fine-jewelry",
        items: [{ name: "925 Silver Jewelry", slug: "925-ilver-ewelry" }, { name: "Men's Fine Jewelry", slug: "men-s-fine-jewelry" }, { name: "Fine Jewelry Sets", slug: "fine-jewelry-sets" }, { name: "Fine Earrings", slug: "fine-earrings" }, { name: "K-Gold", slug: "k-gold" }, { name: "Various Gemstones", slug: "various-gemstones" }, { name: "Pearls Jewelry", slug: "pearls-jewelry" }],
      },
      {
        name: "Wedding & Engagement",
        image: px(1485343, 600),
        slug: "wedding-engagement",
        items: [{ name: "Wedding Hair Jewelry", slug: "wedding-hair-jewelry" }, { name: "Engagement Rings", slug: "engagement-rings" }, { name: "Bridal Jewelry Sets", slug: "bridal-jewelry-sets" }, { name: "Wedding & Engagement", slug: "wedding-engagement-08b4f4" }],
      },
    ],
  },
  {
    name: "Bags & Shoes",
    slug: "bags-luggage",
    icon: "ShoppingBag",
    image: px(1519235, 600),
    subs: [
      {
        name: "Women's Shoes",
        image: px(1519235, 600),
        slug: "women-s-shoes",
        items: [{ name: "Woman Slippers", slug: "woman-slippers" }, { name: "Woman Sandals", slug: "woman-sandals" }, { name: "Flats", slug: "flats" }, { name: "Woman Boots", slug: "woman-boots" }, { name: "Pumps", slug: "pumps" }, { name: "Vulcanize Shoes", slug: "vulcanize-shoes" }],
      },
      {
        name: "Women's Luggage & Bags",
        image: px(1519235, 600),
        slug: "women-s-luggage-bags",
        items: [{ name: "Fashion Backpacks", slug: "fashion-backpacks" }, { name: "Totes", slug: "totes" }, { name: "Clutches", slug: "clutches-e1bfa4" }, { name: "Shoulder Bags", slug: "shoulder-bags-3ae708" }, { name: "Woman Wallets", slug: "woman-wallets" }, { name: "Women's Crossbody Bags", slug: "women-s-crossbody-bags" }, { name: "Evening Bags", slug: "evening-bags" }, { name: "Boys Bags", slug: "boys-bags" }, { name: "Bag Accessories", slug: "bag-accessories" }],
      },
      {
        name: "Men's Luggage & Bags",
        image: px(1519235, 600),
        slug: "men-s-luggage-bags",
        items: [{ name: "Men's Backpacks", slug: "men-s-backpacks" }, { name: "Crossbody Bags", slug: "crossbody-bags" }, { name: "Luggage & Travel Bags", slug: "luggage-travel-bags" }, { name: "Man Wallets", slug: "man-wallets" }, { name: "Briefcases", slug: "briefcases" }, { name: "Waist Bags", slug: "waist-bags" }],
      },
      {
        name: "Men's Shoes",
        image: px(1519235, 600),
        slug: "men-s-shoes",
        items: [{ name: "Casual Shoes", slug: "casual-shoes" }, { name: "Formal Shoes", slug: "formal-shoes" }, { name: "Man Sandals", slug: "man-sandals" }, { name: "Man Boots", slug: "man-boots" }, { name: "Man Slippers", slug: "man-slippers" }, { name: "Vulcanize Shoe", slug: "vulcanize-shoe" }, { name: "Men's Insoles", slug: "men-s-insoles" }],
      },
    ],
  },
  {
    name: "Health, Beauty & Hair",
    slug: "beauty-personal-care",
    icon: "Sparkles",
    image: px(3714720, 600),
    subs: [
      {
        name: "Skin Care",
        image: px(3714720, 600),
        slug: "skin-care",
        items: [{ name: "Body Care", slug: "body-care" }, { name: "Facial Care", slug: "facial-care" }, { name: "Razor", slug: "razor" }, { name: "Face Masks", slug: "face-masks" }, { name: "Essential Oil", slug: "essential-oil" }, { name: "Sun Care", slug: "sun-care" }],
      },
      {
        name: "Makeup",
        image: px(3714720, 600),
        slug: "makeup",
        items: [{ name: "Makeup Set", slug: "makeup-set" }, { name: "Lipstick", slug: "lipstick" }, { name: "False Eyelashes", slug: "false-eyelashes" }, { name: "Makeup Brushes", slug: "makeup-brushes" }, { name: "Eyeshadow", slug: "eyeshadow" }],
      },
      {
        name: "Nail Art & Tools",
        image: px(3714720, 600),
        slug: "nail-art-tools",
        items: [{ name: "Nail Art Kits", slug: "nail-art-kits" }, { name: "Stickers & Decals", slug: "stickers-decals" }, { name: "Nail Decorations", slug: "nail-decorations" }, { name: "Nail Glitters", slug: "nail-glitters" }, { name: "Nail Gel", slug: "nail-gel" }, { name: "Nail Dryers", slug: "nail-dryers" }],
      },
      {
        name: "Beauty Tools",
        image: px(3714720, 600),
        slug: "beauty-tools",
        items: [{ name: "Facial Steamer", slug: "facial-steamer" }, { name: "Face Skin Care Tools", slug: "face-skin-care-tools" }, { name: "Straightening Irons", slug: "straightening-irons" }, { name: "Mirrors", slug: "mirrors-20b836" }, { name: "Curling Iron", slug: "curling-iron" }, { name: "Electric Face Cleanser", slug: "electric-face-cleanser" }],
      },
      {
        name: "Wigs & Extensions",
        image: px(3714720, 600),
        slug: "wigs-extensions",
        items: [{ name: "Human Hair Wigs", slug: "human-hair-wigs" }, { name: "Synthetic Hair Pieces", slug: "synthetic-hair-pieces" }, { name: "Synthetic Wigs", slug: "synthetic-wigs" }, { name: "Hair Braids", slug: "hair-braids" }, { name: "Human Hair Lace Wigs", slug: "human-hair-lace-wigs" }, { name: "Synthetic Lace Wigs", slug: "synthetic-lace-wigs" }],
      },
      {
        name: "Hair Weaves",
        image: px(3714720, 600),
        slug: "hair-weaves",
        items: [{ name: "Hair Weaving", slug: "hair-weaving" }, { name: "Pre-Colored Hair Weave", slug: "pre-colored-hair-weave" }, { name: "Hair Styling", slug: "hair-styling-8fc4c1" }, { name: "Pre-Colored One Pack", slug: "pre-colored-one-pack" }, { name: "Salon Bundle Hair", slug: "salon-bundle-hair" }],
      },
      {
        name: "Hair & Accessories",
        image: px(3714720, 600),
        slug: "hair-accessories",
        items: [{ name: "Human Hair", slug: "human-hair" }, { name: "Headband & Hair Band & Hairpin", slug: "headband-hair-band-hairpin" }],
      },
      {
        name: "Food & Health",
        image: px(3714720, 600),
        slug: "food-health",
        items: [{ name: "Health Care Products", slug: "health-care-products" }],
      },
      {
        name: "Synthetic Hair",
        image: px(3714720, 600),
        slug: "synthetic-hair",
        items: [{ name: "Cosplay Wigs", slug: "cosplay-wigs" }],
      },
    ],
  },
  {
    name: "Consumer Electronics",
    slug: "consumer-electronics",
    icon: "Cpu",
    image: px(909907, 600),
    subs: [
      {
        name: "Portable Audio & Video",
        image: px(909907, 600),
        slug: "portable-audio-video",
        items: [{ name: "Speakers", slug: "speakers" }, { name: "Earphones & Headphones", slug: "earphones-and-headphones" }, { name: "Microphones", slug: "microphones" }, { name: "MP3 Players", slug: "mp3-players" }, { name: "VR & AR Devices", slug: "vr-and-ar-devices" }],
      },
      {
        name: "Accessories & Parts",
        image: px(909907, 600),
        slug: "accessories-parts",
        items: [{ name: "Charger", slug: "charger" }, { name: "Home Electronic Accessories", slug: "home-electronic-accessories" }, { name: "Digital Cables", slug: "digital-cables" }, { name: "Digital Gear Bags", slug: "digital-gear-bags" }, { name: "Audio & Video Cables", slug: "audio-and-video-cables" }, { name: "Batteries", slug: "batteries" }],
      },
      {
        name: "Smart Electronics",
        image: px(909907, 600),
        slug: "smart-electronics",
        items: [{ name: "Smart Watches", slug: "smart-watches" }, { name: "Smart Wearable Accessories", slug: "smart-wearable-accessories" }, { name: "Wearable Devices", slug: "wearable-devices" }, { name: "Smart Home Appliances", slug: "smart-home-appliances" }, { name: "Smart Wristbands", slug: "smart-wristbands" }, { name: "Smart Remote Controls", slug: "smart-remote-controls" }],
      },
      {
        name: "Camera & Photo",
        image: px(909907, 600),
        slug: "camera-photo",
        items: [{ name: "Camcorders", slug: "camcorders" }, { name: "Camera & Photo Accessories", slug: "camera-and-photo-accessories" }, { name: "Action Cameras", slug: "action-cameras" }, { name: "Digital Cameras", slug: "digital-cameras" }, { name: "Camera Drones", slug: "camera-drones" }, { name: "Photo Studio", slug: "photo-studio" }],
      },
      {
        name: "Home Audio & Video",
        image: px(909907, 600),
        slug: "home-audio-video",
        items: [{ name: "Audio Amplifiers", slug: "audio-amplifiers" }, { name: "Home Audio & Video", slug: "home-audio-video-9cefe6" }, { name: "Projectors", slug: "projectors" }, { name: "Projectors & Acessories", slug: "projectors-acessories" }, { name: "TV Receivers", slug: "tv-receivers" }, { name: "Television", slug: "television" }, { name: "TV Sticks", slug: "tv-sticks" }],
      },
      {
        name: "Video Games",
        image: px(909907, 600),
        slug: "video-games",
        items: [{ name: "Gamepads", slug: "gamepads" }, { name: "Joysticks", slug: "joysticks" }, { name: "Stickers", slug: "stickers" }, { name: "Handheld Game Players", slug: "handheld-game-players" }],
      },
    ],
  },
  {
    name: "Phones & Accessories",
    slug: "phones-accessories",
    icon: "Smartphone",
    image: px(607812, 600),
    subs: [
      {
        name: "Cases & Covers",
        image: px(607812, 600),
        slug: "cases-covers",
        items: [{ name: "Silicone Cases", slug: "silicone-cases-804b83" }, { name: "Leather Cases", slug: "leather-cases-6c3002" }, { name: "Cases For iPhone 8 & 8 Plus", slug: "cases-for-iphone-8-8-plus" }, { name: "Patterned Cases", slug: "patterned-cases-e33b8c" }, { name: "Waterptoof Cases", slug: "waterptoof-cases" }, { name: "Flip Cases", slug: "flip-cases-7e7dda" }, { name: "Wallet Cases", slug: "wallet-cases-4d7459" }, { name: "Cases For iPhone 7 & 7 Plus", slug: "cases-for-iphone-7-7-plus" }, { name: "Xiaomi Cases", slug: "xiaomi-cases-f675b5" }, { name: "Galaxy S8 Cases", slug: "galaxy-s8-cases-358467" }, { name: "Huawei Cases", slug: "huawei-cases-1ccb17" }, { name: "IPhone X Cases", slug: "iphone-x-cases-7a9a39" }, { name: "Galaxy S7 Cases", slug: "galaxy-s7-cases-2df78d" }, { name: "Cases For iPhone 6 & 6 Plus", slug: "cases-for-iphone-6-6-plus" }],
      },
      {
        name: "Mobile Phone Accessories",
        image: px(607812, 600),
        slug: "mobile-phone-accessories",
        items: [{ name: "Holders & Stands", slug: "holders-and-stands" }, { name: "Power Bank", slug: "power-bank" }, { name: "Cables", slug: "cables" }, { name: "Screen Protectors", slug: "screen-protectors" }, { name: "Chargers", slug: "chargers" }, { name: "Lenses", slug: "lenses" }],
      },
      {
        name: "Mobile Phone Parts",
        image: px(607812, 600),
        slug: "mobile-phone-parts",
        items: [{ name: "Housings", slug: "housings" }, { name: "Flex Cables", slug: "flex-cables" }, { name: "Mobile Batteries", slug: "mobile-batteries" }, { name: "Touch Panel", slug: "touch-panel" }, { name: "LCDs", slug: "lcds" }, { name: "SIM Card & Tools", slug: "sim-card-and-tools" }],
      },
      {
        name: "Mobile Phones",
        image: px(607812, 600),
        slug: "mobile-phones",
        items: [{ name: "5-inch Display", slug: "5-inch-display" }, { name: "3GB RAM", slug: "3gb-ram" }, { name: "Quad Core", slug: "quad-core" }, { name: "Dual SIM Card", slug: "dual-sim-card" }, { name: "Single SIM Card", slug: "single-sim-card" }],
      },
    ],
  },
  {
    name: "Computer & Office",
    slug: "computer-office",
    icon: "Laptop",
    image: px(1108101, 600),
    subs: [
      {
        name: "Office Electronics",
        image: px(1108101, 600),
        slug: "office-electronics",
        items: [{ name: "Office & School Supplies", slug: "office-and-school-supplies" }, { name: "Printers", slug: "printers" }, { name: "Computer Tablet Accessories", slug: "computer-tablet-accessories" }, { name: "Printer Supplies", slug: "printer-supplies" }, { name: "3D Printers", slug: "3d-printers" }, { name: "3D Pens", slug: "3d-pens" }, { name: "Scanners", slug: "scanners" }],
      },
      {
        name: "Tablet & Laptop Accessories",
        image: px(1108101, 600),
        slug: "tablet-laptop-accessories",
        items: [{ name: "Laptop Bags & Cases", slug: "laptop-bags-and-cases" }, { name: "Tablet Cases", slug: "tablet-cases" }, { name: "Tablet Accessories", slug: "tablet-accessories" }, { name: "Laptop Batteries", slug: "laptop-batteries" }, { name: "Tablet LCD Screens", slug: "tablet-lcd-screens" }],
      },
      {
        name: "Security & Protection",
        image: px(1108101, 600),
        slug: "security-protection",
        items: [{ name: "Surveillance Products", slug: "surveillance-products" }, { name: "Workplace Safety Supplies", slug: "workplace-safety-supplies" }, { name: "Door Intercom", slug: "door-intercom" }, { name: "Alarm & Sensor", slug: "alarm-and-sensor" }, { name: "Fire Protection", slug: "fire-protection" }],
      },
      {
        name: "Networking",
        image: px(1108101, 600),
        slug: "networking",
        items: [{ name: "Networking Tools", slug: "networking-tools" }, { name: "Wireless Routers", slug: "wireless-routers" }, { name: "Network Cards", slug: "network-cards" }, { name: "3G Modems", slug: "3g-modems" }],
      },
      {
        name: "Storage Devices",
        image: px(1108101, 600),
        slug: "storage-devices",
        items: [{ name: "External Hard Drives", slug: "external-hard-drives" }, { name: "USB Flash Drives", slug: "usb-flash-drives" }, { name: "HDD Enclosures", slug: "hdd-enclosures" }, { name: "Memory Cards", slug: "memory-cards" }, { name: "SSD", slug: "ssd" }],
      },
      {
        name: "Laptop & Tablets",
        image: px(1108101, 600),
        slug: "laptop-tablets",
        items: [{ name: "Tablets", slug: "tablets-76ac17" }, { name: "Laptops", slug: "laptops-9b6df6" }],
      },
    ],
  },
  {
    name: "Home, Garden & Furniture",
    slug: "home-garden",
    icon: "Home",
    image: px(1520022, 600),
    subs: [
      {
        name: "Home Storage",
        image: px(1520022, 600),
        slug: "home-storage",
        items: [{ name: "Home Office Storage", slug: "home-office-storage" }, { name: "Furniture", slug: "furniture-dbc6c3" }, { name: "Kitchen Storage", slug: "kitchen-storage" }, { name: "Bathroom Storage", slug: "bathroom-storage" }, { name: "Storage Bottles & Jars", slug: "storage-bottles-jars" }, { name: "Storage Bags & Cases & Boxes", slug: "storage-bags-cases-boxes" }, { name: "Clothing & Wardrobe Storage", slug: "clothing-wardrobe-storage" }, { name: "Seasonal products", slug: "seasonal-products" }, { name: "Stationeries", slug: "stationeries" }],
      },
      {
        name: "Festive & Party Supplies",
        image: px(1520022, 600),
        slug: "festive-party-supplies",
        items: [{ name: "Event & Party Supplies", slug: "event-party-supplies" }, { name: "Decorative Flowers & Wreaths", slug: "decorative-flowers-wreaths" }, { name: "Christmas Decoration Supplies", slug: "christmas-decoration-supplies" }, { name: "Invitation Cards", slug: "invitation-cards" }, { name: "Cake Decorating Supplies", slug: "cake-decorating-supplies" }, { name: "Party Masks", slug: "party-masks" }],
      },
      {
        name: "Kitchen, Dining & Bar",
        image: px(1520022, 600),
        slug: "kitchen-dining-bar",
        items: [{ name: "Dinnerware", slug: "dinnerware" }, { name: "Kitchen Knives & Accessories", slug: "kitchen-knives-accessories" }, { name: "Drinkware", slug: "drinkware" }, { name: "Cooking Tools", slug: "cooking-tools" }, { name: "Barware", slug: "barware" }, { name: "Bakeware", slug: "bakeware" }],
      },
      {
        name: "Home Textiles",
        image: px(1520022, 600),
        slug: "home-textiles",
        items: [{ name: "Bedding Sets", slug: "bedding-sets" }, { name: "Pillows", slug: "pillows" }, { name: "Curtains", slug: "curtains" }, { name: "Cushion Covers", slug: "cushion-covers" }, { name: "Towels", slug: "towels" }, { name: "Comforters", slug: "comforters" }],
      },
      {
        name: "Arts, Crafts & Sewing",
        image: px(1520022, 600),
        slug: "arts-crafts-sewing",
        items: [{ name: "Diamond Painting Cross Stitch", slug: "diamond-painting-cross-stitch" }, { name: "Fabric", slug: "fabric" }, { name: "Lace", slug: "lace" }, { name: "Apparel Sewing & Fabric", slug: "apparel-sewing-fabric" }, { name: "Cross-Stitch", slug: "cross-stitch" }, { name: "Decor Paintings", slug: "decor-paintings" }, { name: "Ribbons", slug: "ribbons" }],
      },
      {
        name: "Musical Instruments",
        image: px(1520022, 600),
        slug: "musical-instruments",
        items: [{ name: "Guitars", slug: "guitars" }, { name: "Violins", slug: "violins" }],
      },
    ],
  },
  {
    name: "Home Improvement",
    slug: "home-improvement",
    icon: "Wrench",
    image: px(462024, 600),
    subs: [
      {
        name: "Tools",
        image: px(462024, 600),
        slug: "tools",
        items: [{ name: "Garden Tools", slug: "garden-tools" }, { name: "Hand Tools", slug: "hand-tools" }, { name: "Tool Sets", slug: "tool-sets" }, { name: "Woodworking Machinery", slug: "woodworking-machinery" }, { name: "Machine Tools & Accessories", slug: "machine-tools-and-accessories" }, { name: "Measurement & Analysis", slug: "measurement-and-analysis" }, { name: "Power Tools", slug: "power-tools" }, { name: "Tools Storage", slug: "tools-storage" }, { name: "Welding Equipment", slug: "welding-equipment" }, { name: "Welding & Soldering Supplies", slug: "welding-and-soldering-supplies" }, { name: "Home Improvement Materials", slug: "home-improvement-materials" }],
      },
      {
        name: "Indoor Lighting",
        image: px(462024, 600),
        slug: "indoor-lighting",
        items: [{ name: "Night Lights", slug: "night-lights" }, { name: "Wall Lamps", slug: "wall-lamps" }, { name: "Ceiling Lights", slug: "ceiling-lights" }, { name: "Chandeliers", slug: "chandeliers" }, { name: "Downlights", slug: "downlights" }, { name: "Pendant Lights", slug: "pendant-lights" }],
      },
      {
        name: "Home Appliances",
        image: px(462024, 600),
        slug: "home-appliances",
        items: [{ name: "Home Appliance Parts", slug: "home-appliance-parts" }, { name: "Kitchen Appliances", slug: "kitchen-appliances" }, { name: "Personal Care Appliances", slug: "personal-care-appliances" }, { name: "Cleaning Appliances", slug: "cleaning-appliances" }, { name: "Air Conditioning Appliances", slug: "air-conditioning-appliances" }],
      },
      {
        name: "Outdoor Lighting",
        image: px(462024, 600),
        slug: "outdoor-lighting",
        items: [{ name: "Solar Lamps", slug: "solar-lamps" }, { name: "Flashlights & Torches", slug: "flashlights-and-torches" }, { name: "Floodlights", slug: "floodlights" }, { name: "String Lights", slug: "string-lights" }, { name: "Underwater Lights", slug: "underwater-lights" }],
      },
      {
        name: "LED Lighting",
        image: px(462024, 600),
        slug: "led-lighting",
        items: [{ name: "LED Spotlights", slug: "led-spotlights" }],
      },
    ],
  },
  {
    name: "Sports & Outdoors",
    slug: "sports-outdoors",
    icon: "Trophy",
    image: px(1485319, 600),
    subs: [
      {
        name: "Sportswear",
        image: px(1485319, 600),
        slug: "sportswear",
        items: [{ name: "Pants", slug: "pants" }, { name: "Sports Accessories", slug: "sports-accessories" }, { name: "Sports Bags", slug: "sports-bags" }, { name: "Outdoor Shorts", slug: "outdoor-shorts" }, { name: "Hiking Jackets", slug: "hiking-jackets" }, { name: "Jerseys", slug: "jerseys" }],
      },
      {
        name: "Other Sports Equipment",
        image: px(1485319, 600),
        slug: "other-sports-equipment",
        items: [{ name: "Camping & Hiking", slug: "camping-hiking" }, { name: "Hunting", slug: "hunting" }, { name: "Fitness & Bodybuilding", slug: "fitness-bodybuilding" }, { name: "Golf", slug: "golf" }, { name: "Musical Instruments", slug: "musical-instruments-b96fe4" }, { name: "Skiing & Snowboarding", slug: "skiing-snowboarding" }],
      },
      {
        name: "Swimming",
        image: px(1485319, 600),
        slug: "swimming",
        items: [{ name: "Bikini Sets", slug: "bikini-sets" }, { name: "One-Piece Suits", slug: "one-piece-suits" }, { name: "Cover-Ups", slug: "cover-ups" }, { name: "Two-Piece Suits", slug: "two-piece-suits" }, { name: "Men's Swimwear", slug: "men-s-swimwear" }, { name: "Children's Swimwear", slug: "children-s-swimwear" }],
      },
      {
        name: "Cycling",
        image: px(1485319, 600),
        slug: "cycling",
        items: [{ name: "Bicycle Lights", slug: "bicycle-lights" }, { name: "Bicycle Frames", slug: "bicycle-frames" }, { name: "Bicycle Helmets", slug: "bicycle-helmets" }, { name: "Cycling Jerseys", slug: "cycling-jerseys" }, { name: "Bicycles", slug: "bicycles-f3b329" }, { name: "Cycling Gloves", slug: "cycling-gloves" }],
      },
      {
        name: "Fishing",
        image: px(1485319, 600),
        slug: "fishing",
        items: [{ name: "Rod Combos", slug: "rod-combos" }, { name: "Fishing Rods", slug: "fishing-rods" }, { name: "Fishing Lines", slug: "fishing-lines" }, { name: "Fishing Lures", slug: "fishing-lures" }, { name: "Fishing Tackle Boxes", slug: "fishing-tackle-boxes" }, { name: "Fishing Reels", slug: "fishing-reels" }],
      },
      {
        name: "Sneakers",
        image: px(1485319, 600),
        slug: "sneakers-c2827a",
        items: [{ name: "Basketball Shoes", slug: "basketball-shoes" }, { name: "Running Shoes", slug: "running-shoes-44629a" }, { name: "Hiking Shoes", slug: "hiking-shoes" }, { name: "Skateboarding Shoes", slug: "skateboarding-shoes" }, { name: "Soccer Shoes", slug: "soccer-shoes" }],
      },
    ],
  },
  {
    name: "Toys, Kids & Babies",
    slug: "baby-kids",
    icon: "Baby",
    image: px(2433041, 600),
    subs: [
      {
        name: "Toys & Hobbies",
        image: px(2433041, 600),
        slug: "toys-hobbies",
        items: [{ name: "Action & Toy Figures", slug: "action-toy-figures" }, { name: "Stuffed & Plush Animals", slug: "stuffed-plush-animals" }, { name: "RC Helicopters", slug: "rc-helicopters" }, { name: "Electronic Pets", slug: "electronic-pets" }, { name: "Blocks", slug: "blocks" }],
      },
      {
        name: "Girls Clothing",
        image: px(2433041, 600),
        slug: "girls-clothing",
        items: [{ name: "Girl Dresses", slug: "girl-dresses" }, { name: "Sleepwear & Robes", slug: "sleepwear-robes" }, { name: "Family Matching Outfits", slug: "family-matching-outfits" }, { name: "Girl Clothing Sets", slug: "girl-clothing-sets" }, { name: "Girl Accessories", slug: "girl-accessories" }, { name: "Tops & Tees", slug: "tops-tees" }],
      },
      {
        name: "Shoes & Bags",
        image: px(2433041, 600),
        slug: "shoes-bags",
        items: [{ name: "Baby's First Walkers", slug: "baby-s-first-walkers" }, { name: "Girls Shoes", slug: "girls-shoes" }, { name: "Boys Shoes", slug: "boys-shoes" }, { name: "School Bags", slug: "school-bags" }, { name: "Kids Wallets", slug: "kids-wallets" }, { name: "Children's Shoes", slug: "children-s-shoes" }],
      },
      {
        name: "Baby Clothing",
        image: px(2433041, 600),
        slug: "baby-clothing",
        items: [{ name: "Baby Accessories", slug: "baby-accessories" }, { name: "Baby Rompers", slug: "baby-rompers" }, { name: "Baby Dresses", slug: "baby-dresses" }, { name: "Baby Pants", slug: "baby-pants" }, { name: "Baby Outerwear", slug: "baby-outerwear" }, { name: "Baby Clothing Sets", slug: "baby-clothing-sets" }],
      },
      {
        name: "Baby & Mother",
        image: px(2433041, 600),
        slug: "baby-mother",
        items: [{ name: "Baby Care", slug: "baby-care" }, { name: "Activity & Gear", slug: "activity-gear" }, { name: "Nappy Changing", slug: "nappy-changing" }, { name: "Backpacks & Carriers", slug: "backpacks-carriers" }, { name: "Maternity", slug: "maternity" }],
      },
      {
        name: "Boys Clothing",
        image: px(2433041, 600),
        slug: "boys-clothing",
        items: [{ name: "Boy Clothing Sets", slug: "boy-clothing-sets" }, { name: "Boy Accessories", slug: "boy-accessories" }, { name: "Outerwear & Coats", slug: "outerwear-coats" }, { name: "Boy Hoodies & Sweatshirts", slug: "boy-hoodies-sweatshirts" }, { name: "Boy Jeans", slug: "boy-jeans" }, { name: "Boy T-Shirts", slug: "boy-t-shirts" }],
      },
    ],
  },
  {
    name: "Automobiles & Motorcycles",
    slug: "automobiles-motorcycles",
    icon: "Car",
    image: px(150337, 600),
    subs: [
      {
        name: "Auto Replacement Parts",
        image: px(150337, 600),
        slug: "auto-replacement-parts",
        items: [{ name: "Other Replacement Parts", slug: "other-replacement-parts" }, { name: "Interior Parts", slug: "interior-parts" }, { name: "Car Lights", slug: "car-lights" }, { name: "Windscreen Wipers & Windows", slug: "windscreen-wipers-and-windows" }, { name: "Car Brake System", slug: "car-brake-system" }, { name: "Exterior Parts", slug: "exterior-parts" }, { name: "Spark Plugs & Ignition System", slug: "spark-plugs-and-ignition-system" }, { name: "Automobiles Sensors", slug: "automobiles-sensors" }],
      },
      {
        name: "Motorcycle Accessories & Parts",
        image: px(150337, 600),
        slug: "motorcycle-accessories-parts",
        items: [{ name: "Other Motorcycle Accessories", slug: "other-motorcycle-accessories" }, { name: "Lighting", slug: "lighting" }, { name: "Helmet Headset", slug: "helmet-headset" }, { name: "Body & Frame", slug: "body-and-frame" }, { name: "Motorcycle Seat Covers", slug: "motorcycle-seat-covers" }, { name: "Motor Brake System", slug: "motor-brake-system" }, { name: "Exhaust & Exhaust Systems", slug: "exhaust-and-exhaust-systems" }],
      },
      {
        name: "Car Electronics",
        image: px(150337, 600),
        slug: "car-electronics",
        items: [{ name: "Vehicle Camera", slug: "vehicle-camera" }, { name: "Car Multimedia Player", slug: "car-multimedia-player" }, { name: "Vehicle GPS", slug: "vehicle-gps" }, { name: "Car Mirror Video", slug: "car-mirror-video" }, { name: "Car Radios", slug: "car-radios" }, { name: "Car Monitors", slug: "car-monitors" }, { name: "GPS Trackers", slug: "gps-trackers" }, { name: "Alarm Systems & Security", slug: "alarm-systems-and-security" }, { name: "DVR & Dash Camera", slug: "dvr-and-dash-camera" }, { name: "Jump Starter", slug: "jump-starter" }],
      },
      {
        name: "Interior Accessories",
        image: px(150337, 600),
        slug: "interior-accessories",
        items: [{ name: "Automobiles Seat Covers", slug: "automobiles-seat-covers" }, { name: "Stowing Tidying", slug: "stowing-tidying" }, { name: "Floor Mats", slug: "floor-mats" }, { name: "Key Case for Car", slug: "key-case-for-car" }, { name: "Steering Covers", slug: "steering-covers" }],
      },
      {
        name: "Tools, Maintenance & Care",
        image: px(150337, 600),
        slug: "tools-maintenance-care",
        items: [{ name: "Paint Care", slug: "paint-care" }, { name: "Other Maintenance Products", slug: "other-maintenance-products" }, { name: "Diagnostic Tools", slug: "diagnostic-tools" }, { name: "Car Washer", slug: "car-washer" }],
      },
      {
        name: "Exterior Accessories",
        image: px(150337, 600),
        slug: "exterior-accessories",
        items: [{ name: "Other Exterior Accessories", slug: "other-exterior-accessories" }, { name: "Car Stickers", slug: "car-stickers" }, { name: "Car Covers", slug: "car-covers" }],
      },
    ],
  },
  {
    name: "Pet Supplies",
    slug: "pet-supplies",
    icon: "Package",
    image: px(1181671, 600),
    subs: [
      {
        name: "Pet Toys",
        image: px(1181671, 600),
        slug: "pet-toys",
        items: [{ name: "Pet Toy Set", slug: "pet-toy-set" }, { name: "Pet Training and Educational Toys", slug: "pet-training-and-educational-toys" }, { name: "Pet Chew Toys", slug: "pet-chew-toys" }, { name: "Pet Chase Toys", slug: "pet-chase-toys" }, { name: "Pet Tunnel Toys", slug: "pet-tunnel-toys" }, { name: "Pet Plush Toys", slug: "pet-plush-toys" }, { name: "Pet Sound Toys", slug: "pet-sound-toys" }],
      },
      {
        name: "Pet Furnitures",
        image: px(1181671, 600),
        slug: "pet-furnitures",
        items: [{ name: "Pet Houses & Cages", slug: "pet-houses-cages" }, { name: "Cat Scratching Posts", slug: "cat-scratching-posts" }, { name: "Pet Furniture Tools", slug: "pet-furniture-tools" }, { name: "Pet Hammocks", slug: "pet-hammocks" }, { name: "Pet Tents", slug: "pet-tents" }, { name: "Cat Trees & Condos", slug: "cat-trees-condos" }, { name: "Dog Stairs & Steps", slug: "dog-stairs-steps" }, { name: "Pet Furniture Protectors", slug: "pet-furniture-protectors" }],
      },
      {
        name: "Pet Outdoor Supplies",
        image: px(1181671, 600),
        slug: "pet-outdoor-supplies",
        items: [{ name: "Pet Bags", slug: "pet-bags-98897d" }, { name: "Pet Seat Belts", slug: "pet-seat-belts" }, { name: "Pet Car Mats", slug: "pet-car-mats" }, { name: "Dog Training Pads & Diapers", slug: "dog-training-pads-diapers" }, { name: "Pet Guardrails", slug: "pet-guardrails" }, { name: "Barking Control Equipments", slug: "barking-control-equipments" }, { name: "Trainers", slug: "trainers" }, { name: "Pet Snacks", slug: "pet-snacks" }],
      },
      {
        name: "Pet Collars, Harnesses & Accessories",
        image: px(1181671, 600),
        slug: "pet-collars-harnesses-accessories",
        items: [{ name: "Pet Leashes", slug: "pet-leashes" }, { name: "Pet Collar, Leash & Harness Sets", slug: "pet-collar-leash-harness-sets" }, { name: "Pet Glasses", slug: "pet-glasses" }, { name: "Pet Harnesses", slug: "pet-harnesses" }, { name: "Pet Collars", slug: "pet-collars" }, { name: "Pet Bows & Ties", slug: "pet-bows-ties" }, { name: "Pet Muzzles", slug: "pet-muzzles" }, { name: "Pet Hair Accessories", slug: "pet-hair-accessories" }, { name: "Pet Headwears", slug: "pet-headwears" }, { name: "Pet Necklaces", slug: "pet-necklaces" }, { name: "Custom Pet tags, Collars, Leashes & Harnesses", slug: "custom-pet-tags-collars-leashes-harnesses" }],
      },
      {
        name: "Pet Bedding",
        image: px(1181671, 600),
        slug: "pet-bedding",
        items: [{ name: "Pet Mats", slug: "pet-mats" }, { name: "Pet Nests", slug: "pet-nests" }, { name: "Pet Blankets & Quilts", slug: "pet-blankets-quilts" }, { name: "Pet Beds", slug: "pet-beds" }],
      },
      {
        name: "Pet Groomings",
        image: px(1181671, 600),
        slug: "pet-groomings",
        items: [{ name: "Pet Nail Polishers", slug: "pet-nail-polishers" }, { name: "Pet Shower Products", slug: "pet-shower-products" }, { name: "Pet Hair Removers & Combs", slug: "pet-hair-removers-combs" }, { name: "Pet Towels", slug: "pet-towels" }],
      },
      {
        name: "Bird Supplies",
        image: px(1181671, 600),
        slug: "bird-supplies",
        items: [{ name: "Bird Toys", slug: "bird-toys" }, { name: "Bird Cages", slug: "bird-cages" }, { name: "Bird Swings", slug: "bird-swings" }, { name: "Bird Feeders", slug: "bird-feeders" }, { name: "Bird Accessories", slug: "bird-accessories" }, { name: "Bird Travel Bags", slug: "bird-travel-bags" }],
      },
      {
        name: "Fish & Aquatic Pets",
        image: px(1181671, 600),
        slug: "fish-aquatic-pets",
        items: [{ name: "Fish Tank Decorations", slug: "fish-tank-decorations" }, { name: "Fish Tanks", slug: "fish-tanks" }, { name: "Fish Tank Cleaning Supplies", slug: "fish-tank-cleaning-supplies" }],
      },
      {
        name: "Pet Apparels",
        image: px(1181671, 600),
        slug: "pet-apparels",
        items: [{ name: "Pet Shoes & Socks", slug: "pet-shoes-socks" }, { name: "Pet Coats & Jackets", slug: "pet-coats-jackets" }, { name: "Pet Functional Clothings", slug: "pet-functional-clothings" }, { name: "Pet Tops", slug: "pet-tops" }, { name: "Pet Clothings", slug: "pet-clothings" }, { name: "Pet Pajamas", slug: "pet-pajamas" }, { name: "Pet Scarves", slug: "pet-scarves" }, { name: "Pet Sweaters", slug: "pet-sweaters" }, { name: "Pet Sweatshirts & Hoodies", slug: "pet-sweatshirts-hoodies" }, { name: "Pet Down & Parkas", slug: "pet-down-parkas" }, { name: "Pet Jumpsuits", slug: "pet-jumpsuits" }, { name: "Pet Bags", slug: "pet-bags" }, { name: "Pet Dresses", slug: "pet-dresses" }],
      },
      {
        name: "Pet Drinking & Feeding",
        image: px(1181671, 600),
        slug: "pet-drinking-feeding",
        items: [{ name: "Pet Drinking Tools", slug: "pet-drinking-tools" }, { name: "Pet Bowls", slug: "pet-bowls" }, { name: "Pet Feeding Tools", slug: "pet-feeding-tools" }],
      },
    ],
  },
]

// Flat lookup: leaf slug -> department + sub metadata
export const LEAF_LOOKUP: Record<string, { department: string; departmentSlug: string; sub: string; subSlug: string; name: string }> = (() => {
  const map: Record<string, { department: string; departmentSlug: string; sub: string; subSlug: string; name: string }> = {}
  for (const d of MARKET_DEPARTMENTS) {
    for (const s of d.subs) {
      for (const item of s.items) {
        map[item.slug] = { department: d.name, departmentSlug: d.slug, sub: s.name, subSlug: s.slug, name: item.name }
      }
    }
  }
  return map
})()

export const MARKET_DEPARTMENT_COUNT = MARKET_DEPARTMENTS.length
export const MARKET_SUB_COUNT = MARKET_DEPARTMENTS.reduce((n, d) => n + d.subs.length, 0)
export const MARKET_LEAF_COUNT = MARKET_DEPARTMENTS.reduce(
  (n, d) => n + d.subs.reduce((m, s) => m + s.items.length, 0),
  0
)
