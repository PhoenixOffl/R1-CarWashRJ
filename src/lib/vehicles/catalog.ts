export interface VehicleModelOption { make: string; modelName: string; vehicleCategory: string }

// Local fallback keeps autocomplete usable if the model catalogue migration/API is unavailable.
export const VEHICLE_MODEL_FALLBACK: VehicleModelOption[] = [
  ["Toyota","Innova","SUV/MUV"],["Toyota","Innova Crysta","SUV/MUV"],["Toyota","Innova Hycross","SUV/MUV"],["Toyota","Fortuner","Premium Cars"],["Toyota","Etios","Sedan/LUV"],["Toyota","Glanza","Hatchback"],["Toyota","Rumion","SUV/MUV"],
  ["Maruti Suzuki","Swift","Hatchback"],["Maruti Suzuki","Dzire","Sedan/LUV"],["Maruti Suzuki","Baleno","Hatchback"],["Maruti Suzuki","WagonR","Hatchback"],["Maruti Suzuki","Alto","Hatchback"],["Maruti Suzuki","Ertiga","SUV/MUV"],["Maruti Suzuki","Brezza","SUV/MUV"],["Maruti Suzuki","Fronx","SUV/MUV"],["Maruti Suzuki","Grand Vitara","SUV/MUV"],
  ["Hyundai","Creta","SUV/MUV"],["Hyundai","Venue","SUV/MUV"],["Hyundai","i10","Hatchback"],["Hyundai","Grand i10","Hatchback"],["Hyundai","i20","Hatchback"],["Hyundai","Verna","Sedan/LUV"],["Hyundai","Alcazar","SUV/MUV"],
  ["Tata","Nano","Hatchback"],["Tata","Tiago","Hatchback"],["Tata","Altroz","Hatchback"],["Tata","Tigor","Sedan/LUV"],["Tata","Nexon","SUV/MUV"],["Tata","Punch","SUV/MUV"],["Tata","Harrier","SUV/MUV"],["Tata","Safari","SUV/MUV"],
  ["Mahindra","Scorpio","SUV/MUV"],["Mahindra","Scorpio-N","SUV/MUV"],["Mahindra","Thar","SUV/MUV"],["Mahindra","Bolero","SUV/MUV"],["Mahindra","XUV500","SUV/MUV"],["Mahindra","XUV700","SUV/MUV"],["Mahindra","XUV 3XO","SUV/MUV"],
  ["Honda","City","Sedan/LUV"],["Honda","Amaze","Sedan/LUV"],["Honda","Activa","Bike"],["Kia","Seltos","SUV/MUV"],["Kia","Sonet","SUV/MUV"],["Kia","Carens","SUV/MUV"],["Renault","Kwid","Hatchback"],["Renault","Triber","SUV/MUV"],["Nissan","Magnite","SUV/MUV"],
  ["Volkswagen","Polo","Hatchback"],["Volkswagen","Virtus","Sedan/LUV"],["Skoda","Slavia","Sedan/LUV"],["Skoda","Kushaq","SUV/MUV"],["MG","Hector","SUV/MUV"],["Jeep","Compass","Premium Cars"],
  ["BMW","3 Series","Premium Cars"],["BMW","X1","Premium Cars"],["Mercedes-Benz","C-Class","Premium Cars"],["Audi","A4","Premium Cars"],
  ["Bajaj","Pulsar","Bike"],["TVS","Apache","Bike"],["TVS","Jupiter","Bike"],["Honda","Shine","Bike"],["Hero","Splendor","Bike"],["Royal Enfield","Classic 350","Bike"],["Royal Enfield","Bullet 350","Bike"],["Yamaha","R15","Bike"],["Suzuki","Access 125","Bike"]
].map(([make, modelName, vehicleCategory]) => ({ make, modelName, vehicleCategory }));
