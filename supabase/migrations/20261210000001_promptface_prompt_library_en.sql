-- Migração 30 — PromptFace: versão em inglês dos cenários (biblioteca bilíngue)
-- Adiciona as colunas *_en em scenarios e preenche com a tradução dos 98 cenários.
-- O prompt em inglês usa esses campos; sem eles, usa o campo em português (fallback).

alter table public.scenarios
  add column if not exists title_en text,
  add column if not exists description_en text,
  add column if not exists default_outfit_en text,
  add column if not exists default_environment_en text,
  add column if not exists default_pose_en text,
  add column if not exists default_lighting_en text,
  add column if not exists default_style_en text;

update public.scenarios set
  title_en = 'Modern Gym',
  description_en = 'Full-body mirror photo in a dark gym lit by blue LED lines contrasting with the equipment in the background.',
  default_outfit_en = 'Fitted short-sleeve black T-shirt and high-waisted gray sweatpants',
  default_environment_en = 'Weight room with wall mirrors, weight racks, dumbbells and treadmills in the background',
  default_pose_en = 'Standing in front of the mirror holding the phone for a selfie, with one arm raised at chest height and the other relaxed at the side of the body',
  default_lighting_en = 'Cold ceiling lighting with blue neon strips and white spotlights',
  default_style_en = 'Casual mirror workout photography'
where id = 'academia-1';

update public.scenarios set
  title_en = 'Self-Portrait in the Sports Locker Room',
  description_en = 'Standing portrait inside a modern locker room with dark lockers and concrete walls, captured in a wide mirror.',
  default_outfit_en = 'Black cotton T-shirt with a front logo, black training shorts, high black socks with a white stripe at the top and black running shoes with a white sole.',
  default_environment_en = 'Commercial locker room with a row of graphite-toned metal lockers, white porcelain tile flooring, black upholstered benches and an exposed gray concrete wall.',
  default_pose_en = 'Standing in front of a mirror, holding the phone at chest height for the self-portrait, body slightly sideways and one leg relaxed in front of the other.',
  default_lighting_en = 'Artificial lighting from square recessed ceiling spotlights, with diffused white light and studio uniformity.',
  default_style_en = 'Casual mirror photo with an open framing, frontal view, reflecting an urban lifestyle aesthetic.'
where id = 'academia-2';

update public.scenarios set
  title_en = 'Adventure in the Blizzard',
  description_en = 'Ski character in a colorful sports outfit in a snow-covered forest.',
  default_outfit_en = 'Color-block ski suit in green, blue and purple, black winter gloves and mirrored-lens ski goggles.',
  default_environment_en = 'Snow-covered pine forest during the day, with the ground gleaming white.',
  default_pose_en = 'Standing with an upright posture, one hand in the pocket and the other touching the back of the neck or adjusting the goggles, looking forward.',
  default_lighting_en = 'Natural overcast daylight, diffuse and soft, typical of snowy days.',
  default_style_en = 'Outdoor lifestyle photography, editorial style for ski and adventure clothing.'
where id = 'academia-3';

update public.scenarios set
  title_en = 'Rider in a Tropical Reserve',
  description_en = 'A rider on a total black 2025 KAWASAKI 650 R in a tropical reserve.',
  default_outfit_en = 'Black T-shirt, black pants, white sneakers and a red cap.',
  default_environment_en = 'Tropical reserve with palm trees, green grass and the house wall in the background.',
  default_pose_en = 'Sitting on the motorcycle, pointing toward the camera.',
  default_lighting_en = 'Even, natural daylight.',
  default_style_en = 'Casual lifestyle photography.'
where id = 'carros-10';

update public.scenarios set
  title_en = 'Behind the Scenes with a Porsche',
  description_en = 'Daytime outdoor setting with a sports supercar and a jet ski in the spotlight.',
  default_outfit_en = 'Basic white T-shirt, light denim shorts and a camouflage cap.',
  default_environment_en = 'Paved courtyard patio with stone flooring, trees in the background and a jet ski parked on a trailer.',
  default_pose_en = 'Seated in the driver''s seat of the sports car with the door open, waving at the photo naturally.',
  default_lighting_en = 'Natural daylight with a clear sky.',
  default_style_en = 'Urban lifestyle photography focused on high-performance vehicles.'
where id = 'carros-11';

update public.scenarios set
  title_en = 'Standard Mountain Road Route',
  description_en = 'Person sitting on a dual-sport motorcycle on a winding asphalt road surrounded by natural vegetation.',
  default_outfit_en = 'Gray hooded sweatshirt, light-wash jeans and flip-flops',
  default_environment_en = 'Rural highway road cutting through hills with dry grass under a clear blue sky',
  default_pose_en = 'Sitting on the motorcycle with hands on the handlebars in a casual riding position',
  default_lighting_en = 'Intense, direct sunlight with natural contrast',
  default_style_en = 'Lifestyle photography focused on outdoor adventure'
where id = 'carros-12';

update public.scenarios set
  title_en = 'Glamour on the Asphalt',
  description_en = 'Elegant casual pose in front of a white sports supercar in a sunny urban setting.',
  default_outfit_en = 'Olive-green military-style jacket, white T-shirt, military green cargo pants and white cork sneakers',
  default_environment_en = 'Urban road asphalt, white sports car in the background, neon lights and distant buildings',
  default_pose_en = 'Standing, arms relaxed with hands in the pants pockets, body centered',
  default_lighting_en = 'Direct late-afternoon sunlight, creating sharp, warm shadows',
  default_style_en = 'Streetwear fashion editorial with high-resolution bokeh'
where id = 'carros-13';

update public.scenarios set
  title_en = 'Urban Style on Two Wheels',
  description_en = 'Street scene featuring a stylish person riding a modern sport motorcycle on a cobblestone road.',
  default_outfit_en = 'Collared shirt with a black-and-white graphic print, straight-cut black pants, and two-tone black-and-white sport sneakers.',
  default_environment_en = 'Narrow cobblestone street lined with residential buildings with exposed brick and concrete facades; several other motorcycles parked or moving in the background, suggesting an active community.',
  default_pose_en = 'Person sitting on the motorcycle, legs spread on the side foot pegs and hands on the handlebars, in the central position of someone riding.',
  default_lighting_en = 'Natural, diffused daylight with soft midday shadows, avoiding backlight.',
  default_style_en = 'Urban lifestyle photography with shallow depth of field to make the motorcycle and rider stand out from the street background.'
where id = 'carros-14';

update public.scenarios set
  title_en = 'Cobblestone Street and Luxury Car',
  description_en = 'An urban nighttime scene focused on high-performance cars and a prestigious aesthetic.',
  default_outfit_en = 'Black hooded sweatshirt (hoodie), black athletic shorts, and white sport sneakers.',
  default_environment_en = 'Narrow cobblestone street in an area of exposed-brick houses, with a view of an illuminated city in the background.',
  default_pose_en = 'Sitting on the car''s hood, holding a cell phone with a casual and confident posture.',
  default_lighting_en = 'Urban nighttime lighting combining the warm light of the streetlamp above, the car''s LED headlights, and the city lights in the background.',
  default_style_en = 'Urban, lifestyle, and street photography in high resolution.'
where id = 'carros-15';

update public.scenarios set
  title_en = 'Sound and Style on the Road',
  description_en = 'Urban lifestyle scene with a white vehicle equipped with a high-performance sound system in the truck bed, parked on a hillside street.',
  default_outfit_en = 'White sports T-shirt, short black shorts, and flip-flops.',
  default_environment_en = 'Uneven asphalt street in a hillside neighborhood, with exposed-brick houses, overhead wiring, and a view of the city in the background.',
  default_pose_en = 'Leaning casually against the side of the truck bed, holding a bottle of water.',
  default_lighting_en = 'Natural daylight, blue sky with strong sun.',
  default_style_en = 'Lifestyle and car photography (realistic).'
where id = 'carros-16';

update public.scenarios set
  title_en = 'Luxury Early Morning',
  description_en = 'Figure leaning against a black supercar on a busy nighttime street.',
  default_outfit_en = 'Black hoodie with details, ripped black jeans, sport sneakers, and a silver watch and necklace.',
  default_environment_en = 'Busy urban street at night with street markets and motorcycles in the background.',
  default_pose_en = 'Leaning against the side of the car, holding a neon drink cup.',
  default_lighting_en = 'Nighttime streetlamp lighting with flares and reflections on the asphalt.',
  default_style_en = 'Urban photography, real photo.'
where id = 'carros-17';

update public.scenarios set
  title_en = 'Supercar Show Day',
  description_en = 'Outdoor photo sessions at a luxury car exhibition event, with a casual and stylish look.',
  default_outfit_en = 'White short-sleeve T-shirt with a black graphic print, black athletic shorts, white jogger sneakers, silver chain around the neck, and a wristwatch.',
  default_environment_en = 'Wide grass field of an outdoor car show, surrounded by several parked supercars, white tents, a crowd of visitors in the background, and green mountains under a clear blue sky.',
  default_pose_en = 'Sitting on the windshield or front hood of a matte black sports car, legs crossed, with one hand resting on the car and holding a green glass bottle in the other.',
  default_lighting_en = 'Direct, intense midday sunlight, creating strong, defined shadows on the ground and enhancing the shine on the car''s hood.',
  default_style_en = 'High-definition lifestyle photography, luxury vehicle editorial style, vibrant weekend atmosphere.'
where id = 'carros-18';

update public.scenarios set
  title_en = 'Night of Big Cars',
  description_en = 'Stylish pose next to a customized sport pickup truck at an urban nighttime event.',
  default_outfit_en = 'Oversized black T-shirt, black sweatpants, black-and-white casual sneakers, sunglasses, and a silver chain.',
  default_environment_en = 'Paved street during a nighttime event, with a customized pickup truck, motorcycles, and a crowd of people in the background.',
  default_pose_en = 'One foot resting on the car''s hood, relaxed body, holding a drink cup.',
  default_lighting_en = 'Warm, dramatic street lighting, contrasting with the dark night sky.',
  default_style_en = 'Urban photography and car culture style, high sharpness with crisp focus on the subject and vehicle.'
where id = 'carros-19';

update public.scenarios set
  title_en = 'Urban Luxury Night',
  description_en = 'Nighttime composition portraying a man beside a luxury sports car on a busy city street.',
  default_outfit_en = 'Casual black short-sleeve shirt, beige dress pants and white sneakers.',
  default_environment_en = 'Urban sidewalk at night, with illuminated restaurant facades, trees and other cars parked in the background.',
  default_pose_en = 'Standing beside the vehicle, holding a phone with a confident and slightly relaxed posture.',
  default_lighting_en = 'Mixed applied nighttime lighting, with warm light from the shop windows in the background and cool reflections on the car''s bodywork.',
  default_style_en = 'High-definition urban lifestyle photography.'
where id = 'carros-20';

update public.scenarios set
  title_en = 'Nighttime at the Park Entrance',
  description_en = 'Figure casually leaning on an orange supercar on the sidewalk at night, with the entrance to Ibirapuera Park in the background.',
  default_outfit_en = 'Graphite dry-touch T-shirt, dark jeans, with a watch and bracelet.',
  default_environment_en = 'City street (São Paulo), sidewalk next to the entrance of Ibirapuera Park, with cars and people in the background.',
  default_pose_en = 'Leaning against the supercar''s bodywork, with one hand in the pants pocket.',
  default_lighting_en = 'Nighttime street lighting combined with the phone''s frontal flash.',
  default_style_en = 'Urban street photography, lifestyle style, vertical framing.'
where id = 'carros-21';

update public.scenarios set
  title_en = 'Luxury Street Car',
  description_en = 'Elegant black and gray clothing against the vibrant red chassis of a luxury sports car on an illuminated urban avenue at night.',
  default_outfit_en = 'Dark gray long-sleeve shirt, black dress pants, black sports sneakers and watch accessories',
  default_environment_en = 'Dynamic urban roads at dusk, glass and steel skyscrapers, buildings with interior lighting and shops with outdoor tables',
  default_pose_en = 'Standing next to the open door of the sports car, with one arm lightly resting on the hood, combining a casual attitude with a stylish bodyguard-like posture',
  default_lighting_en = 'Nighttime ambient lights, neon and glows from building windows, with warm light coming from the streets and natural street lighting',
  default_style_en = 'High-class urban lifestyle documentation, casual street photo with shallow depth of field'
where id = 'carros-22';

update public.scenarios set
  title_en = 'Night in the City with a Supercar',
  description_en = 'Nighttime urban scene with a black supercar parked in front of a glass building with red details on Avenida Paulista.',
  default_outfit_en = 'Fitted black crew-neck T-shirt combined with dark jeans or twill pants and a minimalist wristwatch.',
  default_environment_en = 'Asphalt sidewalk with passing cars and buses in the background, street lighting and a view of modern buildings with a prominent red structure.',
  default_pose_en = 'Standing beside the sports vehicle, one hand in the pants pocket and the other loose, casual and confident posture.',
  default_lighting_en = 'Frontal flash beam that separates the subject from the dark surroundings, contrasted by the yellowish light of the lamp posts and the illuminated city windows.',
  default_style_en = 'Casual urban nighttime photography, using flash to highlight the outfit and the character of the car.'
where id = 'carros-23';

update public.scenarios set
  title_en = 'Sporty Night on the Overpass',
  description_en = 'Man leaning on an olive-green sports car on an elevated overpass at night with the urban skyline in the background.',
  default_outfit_en = 'Black nylon sports jacket, black T-shirt, black tailored pants and sneakers.',
  default_environment_en = 'Urban overpass at night overlooking a river, a viaduct with traffic and a large illuminated suspension bridge in the background.',
  default_pose_en = 'Seated on the front of the sports car, legs crossed, arms relaxed on the thighs, body turned facing the camera.',
  default_lighting_en = 'Mixed artificial nighttime lighting, between the car''s headlight beams and the city lights in the background.',
  default_style_en = 'Urban lifestyle photography, spontaneous style, high quality, focus on the car and the setting.'
where id = 'carros-24';

update public.scenarios set
  title_en = 'Automobile on an Urban Night',
  description_en = 'Nighttime scene on an urban avenue with a blue sports car parked next to a park.',
  default_outfit_en = 'Gray short-sleeve T-shirt and straight-cut black pants.',
  default_environment_en = 'Asphalt sidewalk next to an avenue with trees, a park and residential buildings in the background.',
  default_pose_en = 'Standing, lightly leaning on the car''s hood, with one hand in the pants pocket.',
  default_lighting_en = 'Artificial lighting from street lamps and city lights at night.',
  default_style_en = 'Casual urban lifestyle-style photography.'
where id = 'carros-25';

update public.scenarios set
  title_en = 'Night in the City',
  description_en = 'Nighttime urban scene with a sports car parked in front of an illuminated residential building.',
  default_outfit_en = 'Basic black T-shirt, dark denim shorts and low-top white and black sneakers.',
  default_environment_en = 'Cobblestone sidewalk in front of an urban avenue, with a sports car with open doors in the background and distant residential buildings.',
  default_pose_en = 'Sitting on the sidewalk ground with legs bent, one arm resting on the knee and the other flashing a peace sign.',
  default_lighting_en = 'Artificial street lighting and interior light from the building windows, creating a high contrast between the night shadows and the glow of the lights.',
  default_style_en = 'Lifestyle photography with focus on automotive design and urban environment.'
where id = 'carros-3';

update public.scenarios set
  title_en = 'Black Sedan by the Sea',
  description_en = 'A black sports sedan parked in an asphalt area next to a lake, with palm trees and a jet ski on a trailer in the background under a cloudy sky.',
  default_outfit_en = 'Black short-sleeve T-shirt, white shorts and black sports sneakers with white soles.',
  default_environment_en = 'Asphalt parking lot in a coastal or waterfront area, overlooking the water, tall palm trees and a trailer with a red jet ski in the background.',
  default_pose_en = 'Standing next to the car, lightly leaning the side of the body against the door, with one hand in the shorts pocket.',
  default_lighting_en = 'Diffused natural daylight, with soft shadows and clear reflections on the vehicle''s bodywork.',
  default_style_en = 'Lifestyle photography with focus on sports vehicles, casual style and high contrast.'
where id = 'carros-4';

update public.scenarios set
  title_en = 'Nighttime Street Style',
  description_en = 'Figure in a confident pose sitting on the front of a black sports car on a busy urban street at night.',
  default_outfit_en = 'Black nylon bomber jacket over a dark T-shirt with graphic print, black cargo pants, high-top sneakers in white and brown tones, sunglasses and gold necklace.',
  default_environment_en = 'Urban neighborhood street at night, with colorful residential buildings, electrical wires, lamp posts, string lights and a crowd of people in the background.',
  default_pose_en = 'Sitting on the front hood of the car, with the body slightly leaning forward and hands crossed over the lap.',
  default_lighting_en = 'Artificial nighttime lighting, a mix of lamp post lights, shop lights and reflections on the car, creating a dramatic contrast.',
  default_style_en = 'Urban lifestyle photography, with blurred background (bokeh) to highlight the subject and the vehicle.'
where id = 'carros-5';

update public.scenarios set
  title_en = 'Urban Luxury and Supercar',
  description_en = 'Figure standing leaning against a vibrant lime-green supercar, showing luxurious accessories and a drink cup on a busy, sunny street in a historic city.',
  default_outfit_en = 'Basic white T-shirt, sand-colored cargo pants, thick gold chain, luxury gold watch and sunglasses on the head.',
  default_environment_en = 'Historic cobblestone street with exposed brick facades, clothes drying on balconies and people in the background, contrasting with the low lime-green sports supercar.',
  default_pose_en = 'Standing, with the knee or hip lightly resting against the front of the car hood, flashing a peace sign with one hand and holding a plastic cup with an iced drink in the other.',
  default_lighting_en = 'Natural daylight, clear blue sky, firm shadows and high contrast between the colors of the clothes, the car and the ground-level surroundings.',
  default_style_en = 'Lifestyle photography with focus on status and high-performance cars, saturated tones and detailed sharpness.'
where id = 'carros-6';

update public.scenarios set
  title_en = 'Motorcyclist at the Gas Station at Night',
  description_en = 'A nighttime scene at a gas station, with a person sitting on a motorcycle.',
  default_outfit_en = 'Black T-shirt and black shorts. A neon yellow motorcycle helmet with an orange visor rests on the bike.',
  default_environment_en = 'Shell gas station at night, with fuel pumps and other people blurred in the background.',
  default_pose_en = 'Sitting on the motorcycle, looking over the shoulder toward the camera.',
  default_lighting_en = 'Bright artificial lighting from the gas station, contrasting with the dark nighttime background.',
  default_style_en = 'Realistic lifestyle photography.'
where id = 'carros-7';

update public.scenarios set
  title_en = 'Night at the Gas Station with a Sports Car',
  description_en = 'A person casually leaning against a black sports car at an illuminated gas station at night.',
  default_outfit_en = 'Black hooded sweatshirt, black sports shorts with white side stripes and white sneakers. Holding a smartphone.',
  default_environment_en = 'Shell gas station at night, with artificial lighting, and a black sports car. The ground is cobblestone.',
  default_pose_en = 'Standing, casually leaning against the front of the car, with one leg slightly bent and hands holding a smartphone.',
  default_lighting_en = 'Artificial nighttime lighting from the gas station lights and street lamps, creating an atmosphere with a warm glow.',
  default_style_en = 'Urban and casual photography, with focus on lifestyle and vehicles.'
where id = 'carros-8';

update public.scenarios set
  title_en = 'Golden Supercar at Night',
  description_en = 'A golden supercar parked on a beach sidewalk illuminated by lamp posts and palm trees in the background.',
  default_outfit_en = 'Black hoodie with white print, thick gold chains and gold wristwatch.',
  default_environment_en = 'Nighttime beach sidewalk, sand, tall palm trees and a golden supercar in the foreground.',
  default_pose_en = 'Tilted selfie pose with the hand stretched toward the camera pointing at the car.',
  default_lighting_en = 'Artificial lighting from street lamp posts with strong light and nighttime shadows.',
  default_style_en = 'Nighttime urban photography in selfie format.'
where id = 'carros-9';

update public.scenarios set
  title_en = 'Urban Perspective',
  description_en = 'Cinematic urban scene captured from a low angle, highlighting the grandeur of modern buildings surrounding a figure on a big-city street.',
  default_outfit_en = 'Basic beige T-shirt, olive-green cargo pants, black high-top sneakers, dark sunglasses and headphones around the neck.',
  default_environment_en = 'Urban street between two tall modern buildings with glass and concrete facades, under a blue sky with white clouds.',
  default_pose_en = 'Standing, facing the camera, with a firm posture and one hand holding a thermos bottle.',
  default_lighting_en = 'Natural daylight, with soft shadows and a cloudy sky that diffuses the light.',
  default_style_en = 'Cinematic urban photography with a low angle and strong contre-plongée.'
where id = 'cinematografico-1';

update public.scenarios set
  title_en = 'Nightclub Night',
  description_en = 'Dressed head to toe in a black leather jacket.',
  default_outfit_en = 'Black leather jacket, black jeans and white sneakers',
  default_environment_en = 'Dark nightclub floor with tables and a dance floor area in the background',
  default_pose_en = 'Standing, in profile, holding a plastic cup in hand',
  default_lighting_en = 'Dark ambient lighting with purple and white spotlights',
  default_style_en = 'Nighttime lifestyle photography'
where id = 'festas-1';

update public.scenarios set
  title_en = 'Studio Portrait',
  description_en = 'Minimalist professional portrait with a monochromatic background and high-definition cinematic lighting.',
  default_outfit_en = 'Basic dark T-shirt',
  default_environment_en = 'Photography studio with a smooth backdrop',
  default_pose_en = 'Standing with arms crossed over the chest',
  default_lighting_en = 'Soft studio light with a gradient on the background',
  default_style_en = 'High-resolution professional studio photography'
where id = 'fotografia-2';

update public.scenarios set
  title_en = 'Podcast Studio',
  description_en = 'Man wearing a black hoodie sitting at a wooden table in front of a studio microphone, in a cozy setting with plants and amber lighting.',
  default_outfit_en = 'Black hooded sweatshirt',
  default_environment_en = 'Modern studio with a wooden table, condenser microphone, dark walls with panels and hanging green plants',
  default_pose_en = 'Seated at the table, body slightly leaning forward, hands clasped on the surface',
  default_lighting_en = 'Warm lighting from hanging filament bulbs creating a cozy atmosphere',
  default_style_en = 'Professional studio photography for a podcast'
where id = 'fotografia-3';

update public.scenarios set
  title_en = 'Modern Corporate Portrait',
  description_en = 'Professional photo session in a studio with a blue background and modernist typography in the background.',
  default_outfit_en = 'Blue crew-neck knitted sweater with an open texture',
  default_environment_en = 'Teal studio backdrop with large, blurred white typographic elements in the background',
  default_pose_en = 'Half-body portrait with the body slightly turned in profile while looking directly at the camera with a confident attitude',
  default_lighting_en = 'Soft, diffused studio lighting focused on the face to create depth and highlight the texture of the clothing',
  default_style_en = 'High-resolution studio photography, elegant and minimalist portrait framing'
where id = 'fotografia-4';

update public.scenarios set
  title_en = 'Minimalist Studio Portrait',
  description_en = 'A professional half-body portrait focused on understated elegance and a neutral background.',
  default_outfit_en = 'Black wool suit over a lightweight dark fabric shirt, no tie.',
  default_environment_en = 'Photography studio with a solid dark gray backdrop.',
  default_pose_en = 'Positive and subtle, with the body slightly turned toward the camera, looking directly at it.',
  default_lighting_en = 'Soft studio lighting, with gentle shadows on the background to highlight the subject.',
  default_style_en = 'High-resolution professional portrait photography, sharp focus and low saturation.'
where id = 'fotografia-5';

update public.scenarios set
  title_en = 'Photographer on the Waterfront with a Sports Car',
  description_en = 'A scene of a photographer casually leaning against a red sports car on the waterfront, examining his professional camera, with a coastal city and the ocean in the background.',
  default_outfit_en = 'White T-shirt, green floral shorts with pink details, white sneakers. Holding a professional camera.',
  default_environment_en = 'Outdoors, on a sunny coastal road, with a red sports car. In the background, skyscrapers, a Ferris wheel and the ocean.',
  default_pose_en = 'Casually leaning on the front fender of the car, looking down and holding a professional camera with both hands. One leg slightly crossed over the other.',
  default_lighting_en = 'Bright, direct natural sunlight, creating sharp shadows.',
  default_style_en = 'Lifestyle photography, outdoor portrait, with vibrant colors and a touch of spontaneity.'
where id = 'fotografia-7';

update public.scenarios set
  title_en = 'Sunny Morning in Bed',
  description_en = 'A person lying in bed, with a dramatic beam of sunlight cutting across the face and the surroundings.',
  default_outfit_en = 'Casual white T-shirt',
  default_environment_en = 'Bed with white pillow, simple indoor setting',
  default_pose_en = 'Lying on the back, looking directly at the camera, with the head resting on the pillow',
  default_lighting_en = 'Strong, dramatic natural light, creating sharp contrast of light and shadow on the face and in the surroundings',
  default_style_en = 'Lifestyle photography with natural and dramatic lighting'
where id = 'lifestyle-10';

update public.scenarios set
  title_en = 'Mirror Self-Portrait',
  description_en = 'A figure posing for a mirror photo wearing dark sunglasses and holding a smartphone with an orange case.',
  default_outfit_en = 'Basic short-sleeve black T-shirt, fitted khaki cargo pants and low white sneakers, with dark sunglasses.',
  default_environment_en = 'Modern, minimalist interior, reflected in a large standing mirror, with a hallway in the background, neutral walls and a potted plant.',
  default_pose_en = 'Standing, facing the mirror, holding the phone at chest height with the right hand for the self-portrait and the left hand in the pants pocket.',
  default_lighting_en = 'Soft, natural lighting from the surroundings, creating a subtle shine on the floor and soft shadows.',
  default_style_en = 'Mirror outfit-check style photo with an urban, casual aesthetic.'
where id = 'lifestyle-11';

update public.scenarios set
  title_en = 'Sunset in the Mountains',
  description_en = 'Outdoor social scene on a wooden deck overlooking snow-covered mountains during an intense orange sunset.',
  default_outfit_en = 'Black riding jacket, white T-shirt and light jeans',
  default_environment_en = 'Wooden deck with tables and chairs, bordered by string lights with hanging bulbs and a mountain landscape in the background',
  default_pose_en = 'Standing, holding a glass of wine in the right hand and flashing a victory sign with the left hand',
  default_lighting_en = 'Warm natural sunset light combined with the decorative lights turned on in the setting',
  default_style_en = 'Casual lifestyle photography'
where id = 'lifestyle-12';

update public.scenarios set
  title_en = 'Urban Style on the Platform',
  description_en = 'Laid-back urban scene in a station setting with tiles and a wooden bench.',
  default_outfit_en = 'Black leather jacket, green and black striped T-shirt, brown cap and silver headphones.',
  default_environment_en = 'Platform or public waiting room with light tiled walls and mosaic flooring.',
  default_pose_en = 'Seated on a wooden bench, holding the headphones with one hand.',
  default_lighting_en = 'Diffused, natural ambient lighting.',
  default_style_en = 'Casual streetwear and lifestyle photography.'
where id = 'lifestyle-13';

update public.scenarios set
  title_en = 'Coastal Retreat',
  description_en = 'Casual scene of an individual sitting on large granite rocks on a rocky coast, with the calm sea and horizon in the background under a cloudy sky.',
  default_outfit_en = 'Royal blue sports jersey with the number 34 in white (NFL style), black training shorts, a dark bracelet on the wrist and barefoot.',
  default_environment_en = 'Natural rocky coast with large stone blocks (riprap) and dark sand, with the sea water in the background and a strip of houses in the distance on the horizon.',
  default_pose_en = 'Seated in profile on one of the rocks, legs apart, bare feet on the gravel ground and hands clasped over the lap, looking toward the horizon.',
  default_lighting_en = 'Diffused natural light on a cloudy day, no marked shadows, creating cool, neutral tones in the scene.',
  default_style_en = 'Cute lifestyle photography, focused on spontaneity and connection with nature.'
where id = 'lifestyle-14';

update public.scenarios set
  title_en = 'Casual in a Minimalist Apartment',
  description_en = 'Casual full-body portrait using a mirror in a modern, minimalist residential setting.',
  default_outfit_en = 'Basic white T-shirt, black cargo pants with side pockets and white sneakers.',
  default_environment_en = 'Interior of an apartment with minimalist decor, gray walls, a light rug, floating wooden furniture and a plant in the background.',
  default_pose_en = 'Standing facing the window, holding the phone at chest height for the shot.',
  default_lighting_en = 'Soft natural light coming from the window, discreet shadows.',
  default_style_en = 'Casual selfie with a streetwear and minimalist style.'
where id = 'lifestyle-15';

update public.scenarios set
  title_en = 'Lake Adventure',
  description_en = 'Person riding a jet ski on a calm lake under a blue sky with scattered clouds.',
  default_outfit_en = 'Long-sleeve camouflage-print shirt, black life vest, and wide-brim straw hat.',
  default_environment_en = 'Water surface of a lake or river with dense green vegetation on the far shore and a sunny sky.',
  default_pose_en = 'Sitting on a jet ski, holding the handlebar with one hand and stretching the other arm forward in selfie style.',
  default_lighting_en = 'Natural midday sunlight, creating sparkles on the water and sharp contrasts.',
  default_style_en = 'Outdoor lifestyle photography, casual and spontaneous capture in high definition.'
where id = 'lifestyle-16';

update public.scenarios set
  title_en = 'Afternoon on the Terrace',
  description_en = 'Person sitting in a swivel chair on a high terrace with a panoramic view of the sea and the city at dusk.',
  default_outfit_en = 'Oversized white hoodie with a yellow smiley face print and beige dress pants.',
  default_environment_en = 'Outdoor terrace with porcelain tile flooring, a hanging garden of plants, and a glass barrier with an urban skyline and ocean in the background.',
  default_pose_en = 'Sitting relaxed in the chair, body slightly leaning forward, hands resting comfortably on the knees and thighs.',
  default_lighting_en = 'Warm natural late-afternoon light (golden hour) coming from the side, creating soft shadows and enhancing the texture of the clothing.',
  default_style_en = 'Spontaneous lifestyle photography, casual and clean aesthetic, focused on an open composition showing the landscape.'
where id = 'lifestyle-17';

update public.scenarios set
  title_en = 'Outdoor Coffee at Night',
  description_en = 'Scene of an outdoor café setting at night, featuring pink flowers and warm globe lighting.',
  default_outfit_en = 'Basic white cotton T-shirt, straight-cut black pants, and a black smartwatch on the wrist.',
  default_environment_en = 'Wooden table in a restaurant''s outdoor area, surrounded by lush plants with pink flowers, exposed brick walls, and a night sky in the background.',
  default_pose_en = 'Sitting relaxed in the chair, holding a coffee mug in one hand and resting the other forearm on the chair back.',
  default_lighting_en = 'Warm, ambient nighttime lighting from wall lamps and hanging light globes, creating a cozy atmosphere.',
  default_style_en = 'Urban lifestyle photography with a casual, natural aesthetic, conveying a moment of rest.'
where id = 'lifestyle-18';

update public.scenarios set
  title_en = 'Urban Textile Night',
  description_en = 'Urban portrait in a modern casual style on a terrace with views of the illuminated city in the background.',
  default_outfit_en = 'Basic black T-shirt, silver chain necklaces with a lightning-bolt pendant, and a black leather crossbody bag.',
  default_environment_en = 'Terrace or rooftop with a view of a city skyline at night.',
  default_pose_en = 'Upright, confident posture, looking sideways out of the frame.',
  default_lighting_en = 'Frontal artificial lighting (flash) that highlights the subject against the dark background and city lights.',
  default_style_en = 'Nighttime urban photography and lifestyle style.'
where id = 'lifestyle-19';

update public.scenarios set
  title_en = 'Casual in the Mirror',
  description_en = 'Casual full-body portrait in a modern home environment, captured in a mirror reflection.',
  default_outfit_en = 'Oversized olive-green T-shirt, straight-cut white pants, and low-top sport sneakers in green and white.',
  default_environment_en = 'Contemporary living room with a gray sofa, wooden coffee table with a fruit bowl, light porcelain tile floor, and framed artwork on the wall.',
  default_pose_en = 'Standing, holding the phone with one hand to capture the mirror shot, body facing the camera frontally.',
  default_lighting_en = 'Warm, diffused indoor lighting, typical of a residential setting, with soft reflections on the floor and mirror.',
  default_style_en = 'Lifestyle photography, spontaneous and casual, with smartphone quality.'
where id = 'lifestyle-20';

update public.scenarios set
  title_en = 'Personal Dressing Room',
  description_en = 'Casual portrait in a light-wood modular walk-in closet equipped with organized shelves and drawers.',
  default_outfit_en = 'Caramel-colored knit T-shirt, white dress pants, and brown casual sneakers.',
  default_environment_en = 'Spacious closet with light-wood niches, a central niche with perfume scents, side rods with hanging clothes, and shoe shelves.',
  default_pose_en = 'Standing, body slightly leaning, holding the phone to take the mirror photo with one hand and the other hand in the pants pocket.',
  default_lighting_en = 'Flickering warm lighting with recessed ceiling spotlights, highlighting the texture of the clothing.',
  default_style_en = 'Lifestyle photography and authentic capture.'
where id = 'lifestyle-21';

update public.scenarios set
  title_en = 'Afternoon at the Café',
  description_en = 'Lifestyle-style portrait of a man sitting at a wooden table on a café terrace at dusk, with warm light and bokeh.',
  default_outfit_en = 'Black short-sleeve T-shirt and dark pants',
  default_environment_en = 'Outdoor café terrace with wooden tables, plants, trees and blurred people in the background',
  default_pose_en = 'Seated at the wooden table with arms crossed on the surface, body slightly leaning forward, looking to the side',
  default_lighting_en = 'Golden natural dusk light with warm points of light (bokeh) in the background',
  default_style_en = 'Lifestyle photography with bokeh background, professional quality'
where id = 'lifestyle-22';

update public.scenarios set
  title_en = 'Urban Golden Hour',
  description_en = 'Elegant portrait on an urban rooftop at sunset with a city view.',
  default_outfit_en = 'White cotton dress shirt with rolled-up sleeves and beige sand-toned chino pants.',
  default_environment_en = 'Rooftop or high balcony with the city skyline in the background, dazzled by bokeh.',
  default_pose_en = 'In profile, turning the torso slightly forward with a direct gaze at the camera.',
  default_lighting_en = 'Golden natural dusk light (golden hour) creating a soft glow and warm contours.',
  default_style_en = 'Lifestyle and men''s fashion photography with shallow depth of field and a professional aesthetic.'
where id = 'lifestyle-23';

update public.scenarios set
  title_en = 'Night at a Street Bar',
  description_en = 'Nighttime urban scene with a person standing on the sidewalk holding a drink in front of a busy bar.',
  default_outfit_en = 'Black dress shirt with rolled-up sleeves, dark pants and a silver wristwatch.',
  default_environment_en = 'City sidewalk at night, in front of a bar or restaurant with people talking in the background and cars on the street.',
  default_pose_en = 'Standing, body slightly to the side, holding a glass with the right hand at chest height.',
  default_lighting_en = 'Ambient nighttime lighting with warm lights from the establishment and street lights in the background.',
  default_style_en = 'Urban lifestyle-style photography, realistic and spontaneous.'
where id = 'lifestyle-24';

update public.scenarios set
  title_en = 'City Black Night',
  description_en = 'Man in a dark suit leaning against a metal railing on an urban night, with the illuminated city skyline in the background.',
  default_outfit_en = 'Dark gray textured blazer over a black T-shirt, black dress pants, leather belt and wristwatch.',
  default_environment_en = 'Outdoor sidewalk with a metal guard railing, a park with trees in the background and a panoramic illuminated city at night.',
  default_pose_en = 'Leaning against the metal railing, one leg crossed over the other, one hand in the pants pocket and the body slightly in profile.',
  default_lighting_en = 'Artificial nighttime lighting from street lamps and buildings in the background, creating soft contrast on the suit.',
  default_style_en = 'Sophisticated nighttime streetwear, casual urban style.'
where id = 'lifestyle-25';

update public.scenarios set
  title_en = 'Urban Night',
  description_en = 'Nighttime portrait on a busy avenue in a big city, with illuminated buildings in the background.',
  default_outfit_en = 'Black long-sleeve dress shirt, dark pants and a wristwatch.',
  default_environment_en = 'Urban avenue sidewalk at night, with car traffic and skyscrapers in the background.',
  default_pose_en = 'Full-body, standing, with one hand in the pants pocket.',
  default_lighting_en = 'Urban nighttime lighting, with lamp posts and reflections from the buildings.',
  default_style_en = 'Urban lifestyle and nighttime lifestyle photography.'
where id = 'lifestyle-26';

update public.scenarios set
  title_en = 'Nightingale Street Art',
  description_en = 'Figure casually leaning on a white sports car on a cobblestone street covered in graffiti and lit by street lights at night.',
  default_outfit_en = 'Basic white short-sleeve T-shirt and dark gray sweatpants.',
  default_environment_en = 'Narrow cobblestone street with walls covered in colorful graffiti, parked cars and string lights in the background.',
  default_pose_en = 'Casual lean against the side of the car, with one leg crossed over the other and one arm relaxed at the side of the body.',
  default_lighting_en = 'Mixed nighttime lighting, combining the white glow of the car, warm lights from the background string lights and frontal flash to highlight the subject.',
  default_style_en = 'Urban lifestyle-style photography, casual portrait in a nighttime setting with high depth of field.'
where id = 'lifestyle-27';

update public.scenarios set
  title_en = 'Self-Portrait in a Clothing Store',
  description_en = 'Eye on the mirror in a department store, with storefronts and clothing displays in the background.',
  default_outfit_en = 'Light blue denim jacket with metal details, black T-shirt underneath, slim black pants and classic white sneakers.',
  default_environment_en = 'Interior of a modern clothing store, with denim, shirt and pants displays, light flooring and organized shelves.',
  default_pose_en = 'Standing, facing the mirror, holding the phone at chest height for a self-portrait, weight distributed on both feet.',
  default_lighting_en = 'Indoor lighting with recessed ceiling spotlights and LED strips, creating a bright, neutral environment.',
  default_style_en = 'Casual lifestyle photography, in mirrored self-portrait format, focused on the complete look.'
where id = 'lifestyle-5';

update public.scenarios set
  title_en = 'Mirror Selfie',
  description_en = 'Casual portrait captured in a full-body mirror in a modern, minimalist bedroom.',
  default_outfit_en = 'Basic white T-shirt, olive-green cargo pants and white sneakers',
  default_environment_en = 'Contemporary bedroom with a bed with gray sheets, floating shelves with books and light wood flooring',
  default_pose_en = 'Standing in front of the mirror, holding the phone at chest height to take the selfie, with one hand in the pocket',
  default_lighting_en = 'Soft ambient light provided by LED strips embedded in the ceiling and at the base of the wall',
  default_style_en = 'Casual and spontaneous social photography'
where id = 'lifestyle-6';

update public.scenarios set
  title_en = 'Jet Ski Ride on the Lake',
  description_en = 'A person on a jet ski on a lake, with blue sky and trees in the background.',
  default_outfit_en = 'Camouflage long-sleeve shirt, black life vest and straw hat.',
  default_environment_en = 'On a lake or river, with blue sky and clouds, and a line of green trees in the background, aboard a jet ski.',
  default_pose_en = 'Sitting on a jet ski, holding the handlebars, looking forward.',
  default_lighting_en = 'Bright natural lighting from a sunny day.',
  default_style_en = 'Casual photography, selfie style.'
where id = 'lifestyle-7';

update public.scenarios set
  title_en = 'Farmer in the Corral',
  description_en = 'A person with a cowboy hat and black T-shirt smiling and flashing a ''shaka'' sign in a corral with Nelore cattle in the background.',
  default_outfit_en = 'Black T-shirt with ''BOSS'' logo and black cowboy hat.',
  default_environment_en = 'A farm corral with many head of white Nelore cattle in a dry grass field, under a clear blue sky, with a wooden fence in the foreground.',
  default_pose_en = 'Selfie with a smile, flashing a ''shaka'' (hang loose) sign with the right hand.',
  default_lighting_en = 'Strong, bright natural lighting from a sunny day, with sharp shadows.',
  default_style_en = 'Casual photography, selfie style, with natural light.'
where id = 'lifestyle-8';

update public.scenarios set
  title_en = 'Relaxing on the Couch with a Phone',
  description_en = 'A person casually sitting on a couch, looking at the phone in a home environment.',
  default_outfit_en = 'White T-shirt with Nike logo, black shorts, white Nike flip-flops, gold chain and gold watch.',
  default_environment_en = 'Living room with dark gray couch, wooden furniture in the background and a large lion painting on the wall.',
  default_pose_en = 'Sitting on the couch with legs crossed, holding a smartphone with both hands and looking at the screen.',
  default_lighting_en = 'Soft, diffused ambient lighting, creating a cozy and relaxed atmosphere.',
  default_style_en = 'Casual and authentic lifestyle photography.'
where id = 'lifestyle-9';

update public.scenarios set
  title_en = 'Urban Night Gathering with Sports Cars',
  description_en = 'A person posing on a cobblestone street at night, surrounded by luxury sports cars and a crowd in a vibrant urban setting, holding a cup.',
  default_outfit_en = 'Black long-sleeve hoodie with a gold ''BOSS'' logo, black jeans with a ''BOSS'' logo, gold chain around the neck and watch on the wrist.',
  default_environment_en = 'Cobblestone street in a dense, sloping urban area at night, with houses in the background, luxury sports cars (Ferrari, Porsche, BMW i8) parked and a crowd of people gathered.',
  default_pose_en = 'Standing, facing the camera, with the left arm slightly bent holding a plastic cup.',
  default_lighting_en = 'Artificial nighttime lighting from lamp posts and possibly direct flash, creating a contrast between the well-lit subject and the background with point lights.',
  default_style_en = 'Night street photography, documentary/candid style with focus on the main subject and luxury elements in an urban setting.'
where id = 'luxo-10';

update public.scenarios set
  title_en = 'Executive Helicopter',
  description_en = 'Bust of a figure presenting in front of an executive helicopter on a boarding patio.',
  default_outfit_en = 'Black slim-fit T-shirt with a discreet logo, fitted black sweatpants and caramel-colored sports sneakers.',
  default_environment_en = 'Helipad patio with asphalt, a helicopter with a metallic navy-blue fuselage and gold details in the background, with vegetation and the city in the distance.',
  default_pose_en = 'Standing, facing the camera, with arms open at chest height in a gesture of explanation or presentation.',
  default_lighting_en = 'Diffused natural light from an overcast sky, no harsh shadows, even lighting.',
  default_style_en = 'Professional lifestyle and three-quarter photography, sharp focus on the subject and high-definition realism.'
where id = 'luxo-11';

update public.scenarios set
  title_en = 'Nighttime Empire',
  description_en = 'A casual moment at night in front of an illuminated luxury mansion, with sports cars visible in the background.',
  default_outfit_en = 'Black Nike-print hoodie, gold Cuban-link chain and a solitaire ring.',
  default_environment_en = 'Imposing facade of a white mansion with warm architectural lighting, a spacious garage in the background containing a Lamborghini and a Mercedes G-Wagon.',
  default_pose_en = 'Posing in a self-portrait, holding a slice of bread with red jam near the chin, with a confident, casual expression.',
  default_lighting_en = 'Nighttime lighting with warm, blown-out light coming from the house facade, creating a soft contrast with the dark sky.',
  default_style_en = 'Lifestyle photography, ''flex'' and ostentation aesthetic, sharp focus on the foreground.'
where id = 'luxo-12';

update public.scenarios set
  title_en = 'Night of Luxury and Cars',
  description_en = 'Nighttime self-portrait in front of a bright yellow sports car on a busy street with neon signs.',
  default_outfit_en = 'Black polo shirt with a small logo on the chest and a gold wristwatch.',
  default_environment_en = 'Cobblestone street at night, with a yellow sports car parked in the background and numerous people chatting in front of a pub with the neon sign ''BOLOLÔ''.',
  default_pose_en = 'Self-portrait with the arm extended forward, body in a relaxed frontal position.',
  default_lighting_en = 'Mixed nighttime lighting from neon signs, street lights, and reflections on the car''s body.',
  default_style_en = 'Urban lifestyle photography, focused on luxury vehicles and nightlife.'
where id = 'luxo-13';

update public.scenarios set
  title_en = 'Mirror Self-Portrait in a Luxury Hotel',
  description_en = 'Mirror composition showing an elegant gray suit against a classic, sophisticated interior background.',
  default_outfit_en = 'Gray suit with a grainy texture, black silk shirt with an open spread collar, wristwatch, and thin necklace.',
  default_environment_en = 'Luxury hotel bathroom interior with gold-framed mirrors, a dark green marble countertop, wood paneling, and a classic armchair visible in the background.',
  default_pose_en = 'Self-portrait pose with one arm raised holding the smartphone and the other arm visibly resting with the hand in the pants pocket.',
  default_lighting_en = 'Warm, soft lighting from wall lights with light-colored shades, creating reflections in the mirror and a cozy atmosphere.',
  default_style_en = 'Minimalist mirror-photo style with an Instagram aesthetic and rich finishes.'
where id = 'luxo-14';

update public.scenarios set
  title_en = 'Nighttime Elegance',
  description_en = 'Elegant scene of a man walking in front of a black luxury SUV at night, with flower bushes in the background.',
  default_outfit_en = 'White long-sleeve dress shirt with cuffs and black dress pants.',
  default_environment_en = 'Nighttime exterior, next to a parked black SUV, with bushes and white and pink flowers in the background.',
  default_pose_en = 'In motion, walking forward with an upright posture, looking slightly to the side.',
  default_lighting_en = 'Flash or direct artificial lighting on the subject, creating contrast with the dark background.',
  default_style_en = 'High-quality urban lifestyle photography, sophisticated tone.'
where id = 'luxo-15';

update public.scenarios set
  title_en = 'Millionaire at Night',
  description_en = 'A luxurious red sports car parked on the sidewalk in front of the imposing illuminated facade of the São João do Brasil theater at night.',
  default_outfit_en = 'Navy blue short-sleeve polo shirt and straight-cut cream chino pants, in a light tone.',
  default_environment_en = 'Urban sidewalk strip late at night, next to a red supercar, with the grand illuminated neoclassical theater in the background and other urban lights in the distance.',
  default_pose_en = 'Casual standing pose with the body slightly turned toward the camera, one hand in the pants pocket and the other resting on the side hood of the car, relaxed shoulders.',
  default_lighting_en = 'Combination of warm, low light from the theater in the background, the car''s reflections highlighted and frontal camera flash to detail the subject.',
  default_style_en = 'Dramatic nighttime urban composition, framing with the grand architecture in the background and a focus on contemporary luxury elements.'
where id = 'luxo-16';

update public.scenarios set
  title_en = 'Night at a Luxury Hotel',
  description_en = 'Man at night in front of an elegant black car, with the illuminated facade of a luxury hotel in the background.',
  default_outfit_en = 'Beige linen shirt with rolled-up sleeves and black dress pants',
  default_environment_en = 'Illuminated facade of a luxury hotel at night, with cobblestone flooring, palm trees and a black luxury vehicle in the background',
  default_pose_en = 'Standing next to a black luxury car, hands in the front pants pockets and body slightly turned toward the camera',
  default_lighting_en = 'Artificial nighttime lighting with signage and patio lamps creating a cozy and sophisticated atmosphere',
  default_style_en = 'High-definition urban luxury lifestyle photography'
where id = 'luxo-17';

update public.scenarios set
  title_en = 'Urban Night with a Sports Car',
  description_en = 'A person crouching in front of a vibrant green sports car on a residential street at night, with city lights in the background.',
  default_outfit_en = 'Black T-shirt with white logo, denim shorts and dark sneakers with white stripes.',
  default_environment_en = 'Narrow paved street in a residential area with brick houses, lamp posts, exposed wiring and a vibrant green sports car. In the background, an illuminated urban landscape and mountains.',
  default_pose_en = 'Crouching in front of the car, with one hand making a ''rock on'' gesture.',
  default_lighting_en = 'Artificial nighttime lighting, with street lamp lights and car headlights creating highlights and a warm glow.',
  default_style_en = 'Nighttime urban photography, with a lifestyle touch and focus on the car and the person.'
where id = 'luxo-4';

update public.scenarios set
  title_en = 'Sunset on a Luxury Yacht',
  description_en = 'A person in the spotlight posing on a luxury yacht at sunset, with friends enjoying the scenery in the background.',
  default_outfit_en = 'White T-shirt, black shorts, branded flip-flops, mirrored sunglasses and necklace.',
  default_environment_en = 'Luxurious yacht deck with wooden flooring and recessed lighting, open sea in the background and a vibrant sunset on the horizon.',
  default_pose_en = 'Standing, facing the camera, flashing a peace sign with one hand and holding a beer bottle with the other.',
  default_lighting_en = 'Golden warm sunset lighting, with soft backlight and reflections on the sea, complemented by recessed lights on the deck.',
  default_style_en = 'Lifestyle photography, with vibrant colors and focus on the leisure and luxury atmosphere.'
where id = 'luxo-5';

update public.scenarios set
  title_en = 'Man in a Suit in a Luxurious Setting',
  description_en = 'A person wearing an elegant suit sitting in a sophisticated setting with warm lighting.',
  default_outfit_en = 'Dark gray three-piece suit, black shirt, textured brown tie, brown pocket square, dark sunglasses, gold rings and gold watch.',
  default_environment_en = 'Luxurious interior with dark vertical wood panels, wall sconces with warm light and a light armchair.',
  default_pose_en = 'Sitting comfortably in an armchair, with legs crossed and hands resting on the legs.',
  default_lighting_en = 'Warm, soft ambient lighting from wall sconces, creating a sophisticated mood.',
  default_style_en = 'Editorial photography, luxurious and professional.'
where id = 'luxo-6';

update public.scenarios set
  title_en = 'Stylish Sunset on the Yacht',
  description_en = 'Casual portrait on a yacht sailing through crystal-clear waters under late afternoon light.',
  default_outfit_en = 'Beige polo shirt, white tailored shorts and thick gold necklace.',
  default_environment_en = 'Bow of a yacht with turquoise-green sea, palm trees and hills in the background.',
  default_pose_en = 'Sitting casually on the light wooden deck, body slightly leaning forward and hands resting on the knees.',
  default_lighting_en = 'Lateral golden-hour light, warm and soft, creating reflections on the sea.',
  default_style_en = 'Lifestyle photo with shallow depth of field and vibrant colors.'
where id = 'luxo-7';

update public.scenarios set
  title_en = 'Urban Night with a Golden Car',
  description_en = 'A vibrant nighttime scene on a busy street, with a person posing casually beside a golden sports car.',
  default_outfit_en = 'Black hoodie with a gold ''BOSS'' logo, black sweatpants, black flip-flops and round sunglasses.',
  default_environment_en = 'Busy urban street at night, with brick buildings, lamp posts, overhead wires, food stalls and many people in the background, with a golden sports car in the spotlight.',
  default_pose_en = 'Casually leaning on the hood of a golden sports car with the door open, holding a cup in the right hand and making a finger gesture, with legs crossed in front.',
  default_lighting_en = 'Artificial street lighting, with warm light from the lamp posts creating a bright nighttime atmosphere and reflections on the golden car.',
  default_style_en = 'Street photography, with a vibrant urban lifestyle style, capturing the energy of the nighttime environment.'
where id = 'luxo-8';

update public.scenarios set
  title_en = 'Urban Night with a Sports Car',
  description_en = 'A person casually leaning against a red sports car on a busy city street at night, holding a drink.',
  default_outfit_en = 'Black hooded sweatshirt, black cargo shorts, white sneakers, sunglasses, silver chain necklace and watch.',
  default_environment_en = 'Busy urban street at night, with illuminated buildings, billboards and people in the background, and a red sports car in the foreground.',
  default_pose_en = 'Standing, leaning against the front of a red sports car with one leg crossed over the other, holding a cup with a blue drink.',
  default_lighting_en = 'Artificial nighttime lighting from street lamps and building lights, creating a vibrant urban atmosphere.',
  default_style_en = 'Street photography, nighttime urban lifestyle, with a focus on fashion and luxury.'
where id = 'luxo-9';

update public.scenarios set
  title_en = 'Suspended Over the Abyss',
  description_en = 'A conceptual shot of a figure sitting on a translucent board floating centimeters above the ocean.',
  default_outfit_en = 'Oversized white sports shirt with the number 32 in navy blue, black basketball shorts, long white socks and white high-top leather sneakers.',
  default_environment_en = 'In the middle of the open ocean, with dark blue waves and calm water texture stretching to the horizon.',
  default_pose_en = 'Sitting in a sustained way on a thin acrylic slab suspended over the water, with the torso upright and the legs together at the tip.',
  default_lighting_en = 'Natural, diffused light from an overcast sky, creating soft shadows and a cold, minimalist visual atmosphere.',
  default_style_en = 'Surrealist conceptual photography with clean composition, minimalism in blue and high-end sports aesthetics.'
where id = 'moda-1';

update public.scenarios set
  title_en = 'Minimalist Studio',
  description_en = 'Full-body portrait of a model facing forward against a smooth, vibrant mustard-colored backdrop.',
  default_outfit_en = 'Black cotton hoodie with a comfortable fit and a loose hood.',
  default_environment_en = 'Photography studio with a smooth solid-color backdrop (mustard yellow).',
  default_pose_en = 'Crouching or sitting, body facing the lens, arms crossed over the chest.',
  default_lighting_en = 'Soft, frontal studio lighting that eliminates harsh shadows and highlights the folds of the fabric.',
  default_style_en = 'Clean contemporary photography, focused on casual fashion and simple axial framing.'
where id = 'moda-10';

update public.scenarios set
  title_en = 'Nighttime Urban Sidewalk',
  description_en = 'Nighttime editorial-style street portrait with warm lighting and stone paving.',
  default_outfit_en = 'Dark button-up dress shirt, fitted black dress pants and white-soled sneakers',
  default_environment_en = 'Irregular stone sidewalk next to a historic building with shop windows illuminated at night',
  default_pose_en = 'In motion, walking toward the camera while looking at the phone in his hands',
  default_lighting_en = 'Warm shop-window light (combining gold and amber) combined with the cool luminosity of the streets in the background',
  default_style_en = 'Editorial streetwear, sophisticated urban photography'
where id = 'moda-11';

update public.scenarios set
  title_en = 'Urban Sneaker Closet',
  description_en = 'Model posing in a modern, illuminated closet, showing an urban streetwear look in front of a collector sneaker display case.',
  default_outfit_en = 'Oversized black T-shirt with silver-tone graphic print, wide-cut white jeans and black-and-white Jordan One style sneakers',
  default_environment_en = 'Organized, dark closet with racks full of colorful pieces and a vertically illuminated glass display case showing several sneaker options',
  default_pose_en = 'Sitting in a high-back gaming chair, holding a smartphone to take a mirror photo, with a relaxed posture and one foot forward',
  default_lighting_en = 'Dark, dramatic lighting with emphasis on the vertical LED lamp in cold blue that cuts across the scene and highlights the products in the display case',
  default_style_en = 'Editorial streetwear style with touches of professional product photography and futuristic aesthetics'
where id = 'moda-2';

update public.scenarios set
  title_en = 'Urban Fashion with Graffiti',
  description_en = 'Full streetwear look on a cloudy day with graffiti-covered walls in the background.',
  default_outfit_en = 'Light gray hooded sweatshirt, wide black cargo pants and white sneakers, with a black crossbody bag.',
  default_environment_en = 'Outdoor urban street with walls covered in graffiti and electrical wires visible in the cloudy sky.',
  default_pose_en = 'Standing with both hands holding the drawstring or the edge of the hoodie hood, body facing the camera.',
  default_lighting_en = 'Diffused, cold natural light from a cloudy day.',
  default_style_en = 'Editorial streetwear photography with documentary and laid-back style.'
where id = 'moda-3';

update public.scenarios set
  title_en = 'Mountain Lagoon',
  description_en = 'An urban fashion set amid a snow-covered mountain landscape.',
  default_outfit_en = 'Shiny black bomber jacket, black wool beanie with ponytail, padded gloves and ribbed-texture sweatpants.',
  default_environment_en = 'Snowy valley with wooded hills in the background under a pale sky.',
  default_pose_en = 'Adjusting the sunglasses lenses with both hands and showing close-up details of the fabric.',
  default_lighting_en = 'Cold, diffused winter light with natural directional details.',
  default_style_en = 'Lifestyle fashion editorial with focus on textures and details.'
where id = 'moda-4';

update public.scenarios set
  title_en = 'Urban Trench Coat',
  description_en = 'Mirrored portrait of a man in a modern beige suit with dark sunglasses, standing on a city sidewalk.',
  default_outfit_en = 'Closed beige trench coat, black turtleneck sweater underneath, straight-cut black pants and minimalist white sneakers.',
  default_environment_en = 'Sidewalk of a shopping district or modern skyscraper with large glass walls reflecting the busy street, including parked cars and buildings in the background.',
  default_pose_en = 'Standing, full body, holding a phone at chest height as if taking a selfie or checking the screen, body slightly leaning.',
  default_lighting_en = 'Soft diffused natural light on a cloudy day, with gentle reflections on the glass and minimal shadows.',
  default_style_en = 'Streetwear and urban fashion photography, focused on mirroring and contemporary style.'
where id = 'moda-5';

update public.scenarios set
  title_en = 'Authentic in the Elevator',
  description_en = 'Laid-back casual style with a hoodie and ripped jeans in a modern elevator with golden finishes.',
  default_outfit_en = 'Cream-colored hooded sweatshirt with a front pocket, light jeans with artistic rips at the knees and white sports sneakers.',
  default_environment_en = 'Interior of a contemporary elevator with metallic gold-toned wall panels, chrome handrails and polished marble flooring.',
  default_pose_en = 'Standing, facing the mirror, holding the phone at chest height to capture the image.',
  default_lighting_en = 'Artificial overhead lighting with recessed ceiling spotlights creating soft reflections and shine on the metallic surfaces.',
  default_style_en = 'Realistic lifestyle selfie focused on casual urban fashion and modern architectural details.'
where id = 'moda-6';

update public.scenarios set
  title_en = 'Golden Urban Portrait',
  description_en = 'Street fashion photo session with a strong contrast between black and white tones and gold details.',
  default_outfit_en = 'Printed hooded sweatshirt with the hood raised over the head, with a basic printed T-shirt underneath.',
  default_environment_en = 'Interior with a vibrant background of graphic art painted in gold and black tones, characteristic of a workshop or creative studio environment.',
  default_pose_en = 'Seated facing the camera with the head slightly tilted back, assuming a relaxed and dismissive posture.',
  default_lighting_en = 'Direct, hard lighting, with the use of a selective color filter that highlights the gold and the eyeglass lenses in the background.',
  default_style_en = 'Urban streetwear photography with a retro aesthetic and strong chromatic contrast.'
where id = 'moda-7';

update public.scenarios set
  title_en = 'Cinematic Winter',
  description_en = 'Winter fashion retouch in a snowy forest with blurred people in the background and falling snow.',
  default_outfit_en = 'Long caramel-gray down parka with a hood, white hooded sweatshirt underneath and prismatic mirrored sunglasses (green-tinted lenses).',
  default_environment_en = 'Snow-covered forest landscape with heavy falling snow, with other blurred people in the distant background.',
  default_pose_en = 'Static pose, looking forward, hands in the coat pockets.',
  default_lighting_en = 'Natural overcast sky lighting, cold and diffused, highlighting the texture of the snow.',
  default_style_en = 'Winter fashion photography, cinematic portrait, high resolution, shallow depth of field (bokeh).'
where id = 'moda-8';

update public.scenarios set
  title_en = 'Urban Night Rescue',
  description_en = 'Urban fashion scene in a large illuminated city at night, with blurred skyscraper facades in the background.',
  default_outfit_en = 'Black baseball jacket (varsity jacket) with a white monogram print on the chest, a neutral sweater underneath, and dark jeans.',
  default_environment_en = 'Empty crosswalk or urban plaza, surrounded by many illuminated towers in the distance, with street lamps along the road in the background.',
  default_pose_en = 'Standing, body slightly turned, hands relaxed at the sides, conveying an urban attitude.',
  default_lighting_en = 'Artificial city light at night, with a soft ''bokeh'' effect and warm light reflected on urban surfaces.',
  default_style_en = 'Urban photography, editorial-style portrait with a blurred background (shallow depth of field).'
where id = 'moda-9';

update public.scenarios set
  title_en = 'Seaside Sofa in the Maldives',
  description_en = 'Relaxing scene on a wooden deck beside a tropical beach, with a resort seen in the distance across the turquoise-blue water. The setting is a luxury resort on a desert island, with palm trees and bungalows suspended over the sea. The pose is relaxed, with the body reclined on a white upholstered outdoor sofa, arms resting loosely and legs stretched out. The outfit is casual and suited to the warm weather, consisting of a white T-shirt with a logo, olive-green twill shorts, and white flip-flops, complemented by round sunglasses, a ring, and a metal watch. The lighting is natural and bright, with intense midday sunlight creating defined shadows under the outdoor seat that highlight the texture of the wooden deck. The photographic style is tourist stay photography, with vertical framing and sharp focus on the model and furniture against a slightly blurred ocean background, evoking a luxury vacation lifestyle.',
  default_outfit_en = 'White T-shirt with a brand logo, loose olive-green twill shorts, white flip-flops, sunglasses, a ring, and a metal watch.',
  default_environment_en = 'A wooden deck at a tropical beach resort, with translucent turquoise-blue water, white sand, and distant island resorts with palm trees in the background.',
  default_pose_en = 'Reclined on a white upholstered outdoor sofa, arms stretched over the backrest, legs relaxed, and head discreetly turned to the side.',
  default_lighting_en = 'Intense natural midday sunlight, with bright reflections on the water and light shading under the furniture.',
  default_style_en = 'Natural tourist stay photography, with vertical framing and soft focus on the background scenery.'
where id = 'praia-1';

update public.scenarios set
  title_en = 'Blue Ocean',
  description_en = 'Tide scene with salt water and droplets suspended in the air surrounding the subject in a cold, natural atmosphere.',
  default_outfit_en = 'Light blue thin-fabric shirt, completely soaked and clinging to the body.',
  default_environment_en = 'Open sea with low waves, cloudy sky, and silvery, choppy water.',
  default_pose_en = 'Static posture, immersed up to the chest in the water, with the wet clothing highlighting the silhouette.',
  default_lighting_en = 'Diffused light from an overcast day with high contrast of reflections on the water and salt droplets.',
  default_style_en = 'Cinematic editorial photography focused on details of the water texture and clothing.'
where id = 'praia-2';

update public.scenarios set
  title_en = 'Selfie in a Dark Room',
  description_en = 'A casual portrait of the front panel of the mirror in a dark room, lit by the cold glow of the smartphone screen.',
  default_outfit_en = 'Black zip-up hoodie with a visible silver chain around the neck.',
  default_environment_en = 'Interior of a room with a slightly dusty mirror and a dark, blurred background.',
  default_pose_en = 'Holding the phone close to the face at a selfie angle, body slightly turned to the side.',
  default_lighting_en = 'Cold, direct main lighting from the phone screen, creating high contrast and strong shadows in the background.',
  default_style_en = 'Shot on a smartphone with digital zoom, spontaneous aesthetic and phone-video quality.'
where id = 'redes-3';

update public.scenarios set
  title_en = 'Selfie in a Modern Mirror',
  description_en = 'A casual mirror selfie scene in a modern bathroom with ambient lighting.',
  default_outfit_en = 'Black zip-up sports jacket with a white T-shirt underneath.',
  default_environment_en = 'Modern bathroom with white tiles, an illuminated circular mirror in the background and recessed ceiling lights.',
  default_pose_en = 'Standing, taking a mirror selfie with an orange smartphone, with one hand adjusting the jacket.',
  default_lighting_en = 'Soft, even lighting from recessed ceiling lights and a backlit circular mirror.',
  default_style_en = 'Casual selfie, urban lifestyle.'
where id = 'redes-7';

update public.scenarios set
  title_en = 'Gamer in His Modern Room',
  description_en = 'A person sitting in a gaming chair in a modern, organized room, with ambient lighting and gaming items.',
  default_outfit_en = 'Basic white T-shirt, black shorts and black high crew socks with white stripes, along with a thin necklace and bracelet.',
  default_environment_en = 'Gaming room with gray walls, LED lighting, shelves with consoles and controllers, large monitor with a city image, bed with patterned duvet, snack shelf, gaming chair, coffee table with items and guitar.',
  default_pose_en = 'Sitting in a gaming chair, slightly turned toward the camera, flashing a peace sign with the right hand.',
  default_lighting_en = 'Warm ambient lighting from LED strips on the ceiling and blue LED lights behind the monitor and the controller panel, creating a cozy and modern mood.',
  default_style_en = 'Lifestyle photography, casual and modern, with focus on a personal environment and hobbies.'
where id = 'redes-8';

update public.scenarios set
  title_en = 'Alpine Adventure',
  description_en = 'Photographic composition on a snowy peak at dusk, with technical clothing and ski goggles reflecting the landscape.',
  default_outfit_en = 'Dark windbreaker jackets, black wool beanies, heavy scarves, thermal gloves and ski goggles with chrome mirrored lenses.',
  default_environment_en = 'Snow-covered mountain peak overlooking a vast mountain range in the background under a twilight-toned sky.',
  default_pose_en = 'Group selfie-style position, with the main figure in the foreground and other people in the midground, looking at the camera.',
  default_lighting_en = 'Soft natural light from sunset or sunrise creating a rosy glow on the distant mountains.',
  default_style_en = 'Realistic high-resolution adventure and lifestyle photography.'
where id = 'viagens-1';

update public.scenarios set
  title_en = 'Trip on the Thames',
  description_en = 'Urban scene in London with Tower Bridge in the background and a person wearing a denim jacket over a white shirt.',
  default_outfit_en = 'Grayish-blue denim jacket worn open over a basic white T-shirt.',
  default_environment_en = 'Stone wall along the River Thames, with the iconic Tower Bridge visible in the background.',
  default_pose_en = 'Standing, slightly turned to the side, body subtly leaning with one hand in the jacket pocket.',
  default_lighting_en = 'Diffused natural light from an overcast day, without harsh shadows.',
  default_style_en = 'Casual travel photography focused on the figure with moderate depth.'
where id = 'viagens-10';

update public.scenarios set
  title_en = 'Desert Adventure',
  description_en = 'Outdoor scene on sand dunes next to a camel between two mounts.',
  default_outfit_en = 'White short-sleeve T-shirt, beige lightweight fabric pants, and grayish trail sneakers, with a red-and-white patterned scarf covering the face in keffiyeh style.',
  default_environment_en = 'Desert with rolling reddish sand dunes, minimal low vegetation, and a clear blue sky in the background.',
  default_pose_en = 'Standing, facing the camera, with one arm extended, resting a hand on the camel''s neck.',
  default_lighting_en = 'Natural late-afternoon light (golden hour), creating long, stretched shadows on the sand.',
  default_style_en = 'Travel and tourism photography with a realistic aesthetic and high definition.'
where id = 'viagens-11';

update public.scenarios set
  title_en = 'Nighttime Urban Scene',
  description_en = 'Nighttime urban setting in front of an iconic illuminated bridge, with a city in the background.',
  default_outfit_en = 'White T-shirt, black tailored pants and white sneakers.',
  default_environment_en = 'Traffic road on an elevated passage structure with a modern bridge and a city skyline in the background.',
  default_pose_en = 'Person standing, hands in pockets, discreetly leaning against the front of a sports car.',
  default_lighting_en = 'Artificial nighttime lighting, highlighting the bridge architecture and the reflections on the vehicle.',
  default_style_en = 'Realistic portrait, nighttime urban lifestyle style.'
where id = 'viagens-12';

update public.scenarios set
  title_en = 'Casual in Paris',
  description_en = 'Urban travel scene with a view of the Eiffel Tower, focusing on a casual, relaxed look.',
  default_outfit_en = 'Basic white T-shirt, light jeans and casual white sneakers.',
  default_environment_en = 'Stone sidewalk in Paris, with a panoramic view of the Eiffel Tower and the charm of Parisian buildings in the background.',
  default_pose_en = 'Sitting casually on a stone parapet, legs crossed and one hand resting on the surface.',
  default_lighting_en = 'Natural, diffused light under a clear sky, creating soft shadows and enhancing the vivid colors of the setting.',
  default_style_en = 'Travel photography with a candid, uncomplicated editorial style.'
where id = 'viagens-2';

update public.scenarios set
  title_en = 'Desert Nomad',
  description_en = 'Outdoor scene in the desert with adventure and Bedouin culture elements.',
  default_outfit_en = 'Burgundy zip-up jacket, red and white striped keffiyeh scarf and protective goggles on the head.',
  default_environment_en = 'Field of sand dunes with ATVs moving in the background and a blue sky.',
  default_pose_en = 'Standing with the head raised and an imposing posture, holding an eagle with spread wings on the shoulder.',
  default_lighting_en = 'Natural golden, diffused late-afternoon sunlight.',
  default_style_en = 'Adventure and editorial lifestyle photography.'
where id = 'viagens-3';

update public.scenarios set
  title_en = 'Adventure on the Slopes',
  description_en = 'Casual skiing in a snow-covered mountain setting under an intense blue sky.',
  default_outfit_en = 'Padded black winter bomber jacket, light inner top and ski goggles with iridescent lenses on the forehead.',
  default_environment_en = 'Snow-covered ski slope with snowy mountains in the background and distant skiers in colorful outfits.',
  default_pose_en = 'Person standing, centered in the frame, looking directly at the camera in a relaxed way.',
  default_lighting_en = 'Direct natural daylight, creating strong shadows and highlighting the texture of the snow.',
  default_style_en = 'High-definition adventure and lifestyle photography focused on outdoor living.'
where id = 'viagens-4';

update public.scenarios set
  title_en = 'Riverside Stroll',
  description_en = 'Casual travel portrait next to a large urban river, with a big Ferris wheel and a historic bridge in the background.',
  default_outfit_en = 'Basic white T-shirt, black sports vest on top, light ripped jeans at the knees, white sneakers and a black cap in hand.',
  default_environment_en = 'Stone wall next to a sunny river, with bridges and a large Ferris wheel in the background (reminiscent of Copenhagen).',
  default_pose_en = 'Seated on the stone parapet, legs slightly stretched forward, holding the cap in the lap.',
  default_lighting_en = 'Intense natural midday light with a clear blue sky and defined shadows.',
  default_style_en = 'Lifestyle-style travel photography, half-body framing.'
where id = 'viagens-5';

update public.scenarios set
  title_en = 'Corcovado View',
  description_en = 'Under the shadow of the imposing Christ the Redeemer statue, with a stunning landscape of city and mountains in the background.',
  default_outfit_en = 'Fitted black long-sleeve T-shirt and casual beige twill pants, with sunglasses.',
  default_environment_en = 'Tijuca National Park in Rio de Janeiro, positioned just below the Christ the Redeemer statue, with a panoramic view of the city and Guanabara Bay.',
  default_pose_en = 'Standing in a straight, natural way, hands in the pants pockets, looking directly at the camera.',
  default_lighting_en = 'Intense natural daylight, clear blue sky, creating contrast with the pale color of the stone statue.',
  default_style_en = 'Casual traveler photo (''smug''). Urban landscape photography integrated with a tourist monument.'
where id = 'viagens-6';

update public.scenarios set
  title_en = 'Crystal-Clear Lake in the Forest',
  description_en = 'Person walking on a trail with views of an emerald-green lake surrounded by dense conifer forest.',
  default_outfit_en = 'Black padded winter jacket over a white T-shirt, black shorts, white sneakers, and a backpack.',
  default_environment_en = 'Lakeshore in a dense forest, with lush vegetation along the trail and tall trees reflected in the water.',
  default_pose_en = 'Standing, facing the camera, with a relaxed posture and arms at the sides, or in motion walking along the trail.',
  default_lighting_en = 'Soft natural daylight, with gentle shadows from the forest.',
  default_style_en = 'Travel photography and outdoor lifestyle, with a classic composition.'
where id = 'viagens-7';

update public.scenarios set
  title_en = 'Bus Trip',
  description_en = 'Person pictured sitting by the window of a bus, as in a selfie photo, with the landscape passing by through the glass in the background.',
  default_outfit_en = 'Basic off-white (beige) crew-neck T-shirt.',
  default_environment_en = 'Interior of a tour bus, in a black leather seat by the window with a dark curtain and overhead shelves.',
  default_pose_en = 'Sitting, looking at the camera with a hand scratching the temple and adjusting the hair.',
  default_lighting_en = 'Diffused, yellowish natural lighting filtered through the bus window.',
  default_style_en = 'Casual travel selfie-style photo, with slight blur and a close framing.'
where id = 'viagens-8';

update public.scenarios set
  title_en = 'Sunset in Rio',
  description_en = 'Golden skin lit by side sunlight on a Rio beach with hills in the background, in a travel lifestyle style.',
  default_outfit_en = 'Black sleeveless tank top and a thin silver chain necklace.',
  default_environment_en = 'Wet beach sand with breaking waves and iconic hills in the background under a light blue sky.',
  default_pose_en = 'Standing in a half-body shot, turned sideways, body slightly tilted with arms relaxed at the sides.',
  default_lighting_en = 'Warm natural late-afternoon light, with side sun creating a golden highlight on the skin and soft shadows.',
  default_style_en = 'Natural travel lifestyle photo, vertical framing with a blurred background, blue, sand, and warm tones palette.'
where id = 'viagens-9';

-- Verificação: quantos cenários têm a versão em inglês completa.
select count(*) as cenarios_com_en from public.scenarios
where description_en is not null and description_en <> '';
select count(*) as total_cenarios from public.scenarios;