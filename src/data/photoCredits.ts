/** Menu photos come from Wikimedia Commons under free licenses; these credits are required by them. */
export interface PhotoCredit {
  file: string;
  usedFor: string;
  title: string;
  author: string;
  license: string;
  source: string;
}

export const PHOTO_CREDITS: PhotoCredit[] = [
  { file: 'hero.webp', usedFor: "Splash screen", title: "Pizza argentina cortada en porciones con aceitunas de Mendoza.jpg", author: "Horacio Cambeiro", license: 'CC BY-SA 3.0', source: "https://commons.wikimedia.org/wiki/File:Pizza_argentina_cortada_en_porciones_con_aceitunas_de_Mendoza.jpg" },
  { file: 'pz-cheese.webp', usedFor: "Cheese Pizza", title: "Whole cheese pizza sliced into eight pieces inside a cardboard delivery box.jpg", author: "Oleg Yunakov", license: 'CC BY-SA 4.0', source: "https://commons.wikimedia.org/wiki/File:Whole_cheese_pizza_sliced_into_eight_pieces_inside_a_cardboard_delivery_box.jpg" },
  { file: 'pz-pepperoni.webp', usedFor: "Pepperoni Pizza (also sign-in screen)", title: "Pepperoni Pizza from Fellini\u2019s Pizza.jpg", author: "BullDawg2021", license: 'CC BY 4.0', source: "https://commons.wikimedia.org/wiki/File:Pepperoni_Pizza_from_Fellini%E2%80%99s_Pizza.jpg" },
  { file: 'pz-meat.webp', usedFor: "Meat Lovers", title: "Sammy's Pizza Falher Alberta Meat Lovers Pizza (10354092396).jpg", author: "Elsie Hui", license: 'CC BY 2.0', source: "https://commons.wikimedia.org/wiki/File:Sammy%27s_Pizza_Falher_Alberta_Meat_Lovers_Pizza_(10354092396).jpg" },
  { file: 'pz-veggie.webp', usedFor: "Veggie Supreme", title: "Vegetable pizza food.jpg", author: "Waran R Samay", license: 'CC BY 4.0', source: "https://commons.wikimedia.org/wiki/File:Vegetable_pizza_food.jpg" },
  { file: 'pz-margherita.webp', usedFor: "Margherita", title: "Pizza Margherita ().JPG", author: "Lombroso", license: 'CC BY-SA 4.0', source: "https://commons.wikimedia.org/wiki/File:Pizza_Margherita_().JPG" },
  { file: 'pz-hawaiian.webp', usedFor: "Hawaiian", title: "Hawaiian pizza image.jpg", author: "Elsie Hui", license: 'CC BY 2.0', source: "https://commons.wikimedia.org/wiki/File:Hawaiian_pizza_image.jpg" },
  { file: 'sd-knots.webp', usedFor: "Garlic Knots", title: "2022-02-05 17 35 41 New York Bakery garlic knots in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg", author: "Famartin", license: 'CC BY-SA 4.0', source: "https://commons.wikimedia.org/wiki/File:2022-02-05_17_35_41_New_York_Bakery_garlic_knots_in_the_Franklin_Farm_section_of_Oak_Hill,_Fairfax_County,_Virginia.jpg" },
  { file: 'sd-wings.webp', usedFor: "Wings (10 pc)", title: "Chicken wings at O'Learys.jpg", author: "JIP", license: 'CC BY-SA 4.0', source: "https://commons.wikimedia.org/wiki/File:Chicken_wings_at_O%27Learys.jpg" },
  { file: 'sd-breadsticks.webp', usedFor: "Breadsticks", title: "Mary's Pizza Shack - July 2025 - Sarah Stierch 02.jpg", author: "Missvain", license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Mary%27s_Pizza_Shack_-_July_2025_-_Sarah_Stierch_02.jpg" },
  { file: 'sd-cheesybread.webp', usedFor: "Cheesy Bread", title: "Drunken cheesy bread (3868252713).jpg", author: "Karen and Brad Emerson", license: 'CC BY 2.0', source: "https://commons.wikimedia.org/wiki/File:Drunken_cheesy_bread_(3868252713).jpg" },
  { file: 'dr-coke.webp', usedFor: "Coca-Cola 2L", title: "Tumbler of cola with ice.jpg", author: "Simon Cousins", license: 'CC BY 2.0', source: "https://commons.wikimedia.org/wiki/File:Tumbler_of_cola_with_ice.jpg" },
  { file: 'dr-sprite.webp', usedFor: "Sprite 2L", title: "Enjoy soft drink.jpg", author: "JIP", license: 'CC BY-SA 4.0', source: "https://commons.wikimedia.org/wiki/File:Enjoy_soft_drink.jpg" },
  { file: 'dr-diet.webp', usedFor: "Diet Coke 2L", title: "Glass cola.jpg", author: "pic_p_ter", license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Glass_cola.jpg" },
  { file: 'dr-water.webp', usedFor: "Bottled Water", title: "Plastic Water Bottle.jpg", author: "Kykywinks", license: 'CC BY-SA 4.0', source: "https://commons.wikimedia.org/wiki/File:Plastic_Water_Bottle.jpg" },
  { file: 'ds-cinnamon.webp', usedFor: "Cinnamon Sticks", title: "Cinnamon Twists detail.jpg", author: "Janet Hudson", license: 'CC BY 2.0', source: "https://commons.wikimedia.org/wiki/File:Cinnamon_Twists_detail.jpg" },
  { file: 'ds-brownie.webp', usedFor: "Fudge Brownie", title: "Chocolate brownies without table.jpg", author: "Lyzzy (Wikimedia Commons user)", license: 'CC BY-SA 3.0', source: "https://commons.wikimedia.org/wiki/File:Chocolate_brownies_without_table.jpg" },
  { file: 'ds-cookie.webp', usedFor: "Chocolate Chip Cookie", title: "Choc-Chip-Cookie.jpg", author: "Evan-Amos", license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Choc-Chip-Cookie.jpg" },
];
