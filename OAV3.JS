/**
 * OAV Mantra Classes - Main Client-Side Application
 * Supports dynamic session tracking, toast notifications, enrollment & UPI payments,
 * district/school selector, and FAQ accordions.
 */

// School database for all 30 districts in Odisha
const schoolData = {
    'Angul': [
        'OAV BANMALIPUR ATHMALLIK',
        'OAV GOPINATHPUR CHENDIPADA',
        'OAV JHARABERENI KANIHA',
        'OAV KHANDAHARA ANGUL',
        'OAV RANIAKATA KISHORENAGAR',
        'OAV SHANTRI BANARPAL',
        'OAV SUBARNAPALI PALLAHARA',
        'OAV MAHULAPAL TALCHER'
    ],
    'Balangir': [
        'OAV BHAINSA PATNAGARH',
        'OAV BHALUMUNDA BANGOMUNDA',
        'OAV BHARUAMUNDA BELPARA',
        'OAV BIBINA SAINTALA',
        'OAV CHANDRAPUR DEOGAON',
        'OAV DUDUKA AGALPUR',
        'OAV JHARMUNDA LOISINGHA',
        'OAV JHARNI TUREKELA',
        'OAV KHAPRAKHOL KHAPARAKHOL',
        'OAV KURSUD TITILAGARH',
        'OAV MAHIMUNDA PUINTALA',
        'OAV MURIBAHAL MURIBAHAL',
        'OAV PATHACHEPA BOLANGIR',
        'OAV TENTULIKHUNTI GUDVELLA'
    ],
    'Balasore': [
        'OAV JAGESWARPADA BAHANAGA',
        'OAV BALARAMPUR BALIAPAL',
        'OAV PATHARAJHADA BASTA',
        'OAV KANTHIBHURI BHOGRAI',
        'OAV KALIKA JALESWAR',
        'OAV ARJUNPUR KHAIRA',
        'OAV JAMUDIHA NILAGIRI',
        'OAV DHIMPURA OUPADA',
        'OAV SUTEI REMUNA',
        'OAV DAKHINAODA SIMULIA',
        'OAV NADIGAON SORO',
        'OAV HINJALA BALASORE SADAR'
    ],
    'Bargarh': [
        'OAV AMBABHONA AMBABHONA',
        'OAV BALIDHIPA JHARBANDH',
        'OAV BANDHUPALI RAJBORASAMBAR',
        'OAV BARPADAR BHEDEN',
        'OAV BARPALI BARPALI',
        'OAV BHOIPURA ATTABIRA',
        'OAV FREZORPUR PAIKMAL',
        'OAV GAISILET GAISILET',
        'OAV GIVINDAPUR BARGARH',
        'OAV KANGAON SOHELLA',
        'OAV KESHAIPALI BHATLI',
        'OAV M-GANDAPALI BIJEPUR'
    ],
    'Bhadrak': [
        'OAV ERAM BASUDEVPUR',
        'OAV OLANGA BHADRAK',
        'OAV UTTARABADA BHANDARIPOKHARI',
        'OAV PALLASGADIA BONTH',
        'OAV MAJHIGAON CHANDABALI',
        'OAV SHYAMPUR DHAMNAGAR',
        'OAV SANTHAPURA TIHIDI'
    ],
    'Boudh': [
        'OAV TETELENGA BOUDH',
        'OAV MANIPUR HARBHANGA',
        'OAV AINLACHUAN KANTAMAL'
    ],
    'Cuttack': [
        'OAV ACHALKOT TIGIRIA',
        'OAV CHITALPUR KANTAPARA',
        'OAV GOVINDPUR BANKI-D PADA',
        'OAV JOKIDOLA BANKI',
        'OAV KANDARKANA TANGI',
        'OAV KAUDUKOLA MAHANGA',
        'OAV KIRIKICHA BADAMBA',
        'OAV KULAGAINSALO NISCHINTAKOILI',
        'OAV KULAILO ATHAGARH',
        'OAV PAIKAPADAPATNA NARASINGHPUR',
        'OAV RAGHABAPUR SALIPUR',
        'OAV RAMDASPUR BARANGA',
        'OAV SRIRAM CUTTACKSADAR',
        'OAV TOLA GOPINATHPUR NIALI'
    ],
    'Deogarh': [
        'OAV BARKOTE BARKOTE',
        'OAV BUDHAPAL REAMAL',
        'OAV TILEIBENI TILEIBENI'
    ],
    'Dhenkanal': [
        'OAV ANKARANTIPUR ODAPADA',
        'OAV BARIHAPUR PARAJANG',
        'OAV BISWANATHPUR GONDIA',
        'OAV JANTARIBOL KAMAKHYANAGAR',
        'OAV KANDHARA KANKADAHAD',
        'OAV MAHISHPAT DHENKANAL SADAR',
        'OAV NIJIGARH HINDOL',
        'OAV PURUSOTTAMPUR BHUBAN'
    ],
    'Gajapati': [
        'OAV LINGIPUR GOSANI',
        'OAV GUMMA GUMMA',
        'OAV ALADA KASHINAGAR',
        'OAV GUNDIMA MOHANA',
        'OAV PARIMALA NUAGADA',
        'OAV CHELLIGIDA RAYAGADA'
    ],
    'Ganjam': [
        'OAV BADAPUR PATRAPUR',
        'OAV BAURIGANDAPALLI KHALLIKOTE',
        'OAV BHATAKUMARADA P PUR',
        'OAV BHUSUNDA SHERAGADA',
        'OAV CHAMAKHANDI CHHATARPUR',
        'OAV CHANAMERI SANAKHEMUNDI',
        'OAV GOLIA BUGUDA',
        'OAV HATIOTA POLOSARA',
        'OAV JAMAGARADA JAGANNATH PRASAD',
        'OAV JILLUNDIPALII BHANJANAGAR',
        'OAV KABISURYANAGAR',
        'OAV KARAPALLI RANGAILUNDA',
        'OAV KUSAGUMA DHARAKOTE',
        'OAV KUSUMI KUKUDAKHANDI',
        'OAV NIMINA ASKA',
        'OAV PITATALI CHIKTI',
        'OAV BELLAGUNTHA',
        'OAV RAJAPUR BEGUNIPADA',
        'OAV SASANAMBAGAN HINJILICUT',
        'OAV SATRUSOLA GANJAM',
        'OAV SIDHESWAR DIGAPAHANDI',
        'OAV SORADA SORADA'
    ],
    'Jagatsinghpur': [
        'OAV KORKARA RAGHUNATHPUR',
        'OAV MULISINGH TIRTOL',
        'OAV DUA BALIKUDA',
        'OAV SADHEISASAN BIRIDI',
        'OAV SIHA ERASAMA',
        'OAV SALIJANGA JAGATSINGPUR',
        'OAV AGAPAL KUJANG',
        'OAV DAUGAON NAUGAON'
    ],
    'Jajapur': [
        'OAV RASULPUR RASULPUR',
        'OAV DARPANI BADCHANA',
        'OAV UTTARKUL BINJHARPUR',
        'OAV GOHIRAPATTOLI DANAGADI',
        'OAV MALLIKAPUR DASARATHPUR',
        'OAV DEULIPAL DHARMASALA',
        'OAV JAMDHAR JAJPUR',
        'OAV BEGANA KOREI',
        'OAV MADHAPUR SUKINDA'
    ],
    'Jharsuguda': [
        'OAV KATAPALI JHARSUGUDA',
        'OAV KIMIRA KIRIMIRA',
        'OAV PATRAPALI KOLABIRA',
        'OAV MUDRAJORE LAIKERA',
        'OAV LAKHANPUR LAKHANPUR'
    ],
    'Kalahandi': [
        'OAV MUSIGUDA BHAWANIPATNA',
        'OAV PARLA DHARMAGARH',
        'OAV GOLAMUNDA GOLAMUNDA',
        'OAV CHANCHARAPADA JAIPATNA',
        'OAV JUNAGARH JUNAGARH',
        'OAV KALAMPUR KALAMPUR',
        'OAV REGADA KARLAMUNDA',
        'OAV MASANIMUNDA KESINGA',
        'OAV BONGOMUNDA KOKSARA',
        'OAV DHANURBHATA LANJIGARH',
        'OAV MADANPUR RAMPUR MADANPUR RAMPUR',
        'OAV CHAPATAKHANDA NARLA',
        'OAV TH. RAMPUR TH. RAMPUR'
    ],
    'Kandhamal': [
        'OAV CHAKAPAD CHAKAPAD',
        'OAV DANDAPADAR BALIGUDA',
        'OAV DARINGBADI DARINGBADI',
        'OAV DHOBATOTA PHULBANI',
        'OAV DINDIRAGAON PHIRINGIA',
        'OAV DUTIMENDI KHAJURIPADA',
        'OAV G.UDAYAGIRI G.UDAYGIRI',
        'OAV JALESPATTA TUMUDIBANDHA',
        'OAV KUDUTULI K.NUAGAM',
        'OAV NUAGAON KOTAGARH',
        'OAV RAIKIA RAIKIA',
        'OAV SALAPGAM TIKABALI'
    ],
    'Kendrapara': [
        'OAV BELESWARP AUL',
        'OAV MANGARRAJPUR DERABISH',
        'OAV JAMUNAPADA GARADAPUR',
        'OAV TARANDO KENDRAPARA',
        'OAV ADOI MAHAKALPARA',
        'OAV UTTARANGA MARSHAAGHAI',
        'OAV BANTO PATTAMUNDAI',
        'OAV ACHINTA RAJKANIKA',
        'OAV MANGARRAJPUR RAJNAGAR'
    ],
    'Kendujhar': [
        'OAV SALAPADA ANANDAPUR',
        'OAV TALACHAMPEI BANSPAL',
        'OAV CHAMPUA CHAMPUA',
        'OAV SUANPADA GHASIPURA',
        'OAV TIKIRA GHATAGAON',
        'OAV HARICHANDANPUR HARICHANDANPUR',
        'OAV SUNDARAPAL HATADIHI',
        'OAV LAHANDA JODA',
        'OAV KENDIPOSI PATNA',
        'OAV SAHARAPADA SAHARAPADA',
        'OAV ORIA TELKOI',
        'OAV BODAPALASA KENDUJHAR SADAR'
    ],
    'Khordha': [
        'OAV ANDHURUA BHUBANESWARA',
        'OAV BEGUNIA BEGUNIA',
        'OAV ADIPADA TANGI',
        'OAV BENTAPUR BALIANTA',
        'OAV BHAKRASAHI BALIPATNA',
        'OAV BHATAPADA BANAPUR',
        'OAV GAINADA CHILIKA',
        'OAV PICHUKULI BOLAGARH',
        'OAV SANDHAPUR JATANI',
        'OAV SIALIA KHORDHA'
    ],
    'Koraput': [
        'OAV CHANDRAPADA BOIPARIGUDA',
        'OAV GANINAYAKPUT NANDAPUR',
        'OAV GOUDAGUDA LAXMIPUR',
        'OAV GUNDAL KUNDURA',
        'OAV JAYANTIGIRI JEYPORE',
        'OAV KOTIA POTANGI',
        'OAV KOTPAD KOTPAD',
        'OAV MACHHARA KORAPUT',
        'OAV MESSINGPUT LAMTAPUT',
        'OAV NILABADI BANDHUGAON',
        'OAV PACHINGI NARYANPATNA',
        'OAV PARAJAPUKI DASMANTPUR',
        'OAV POTTANGI POTTANGI',
        'OAV PUNGAR SEMILIGUDA',
        'OAV TARABHATTA BORIGUMA'
    ],
    'Malkangiri': [
        'OAV KANGARUKONDA KALIMELA',
        'OAV PODAGHAT KHAIRPUT',
        'OAV CHITRAKONDA KORUKUNDA',
        'OAV GUNDURIGUDA KUDUMULUGUMA',
        'OAV GONDHIPALLY MALKANGIRI',
        'OAV JULUNIBAHAL MATHILI',
        'OAV BAPANPALLI PODIA'
    ],
    'Mayurbhanj': [
        'OAV BADADALIMA TIRING',
        'OAV BADADEULI KARANJIA',
        'OAV BADASAHI BARSAHI',
        'OAV BHALIASOLE SULIAPADA',
        'OAV BHALUBASA KAPTIPADA',
        'OAV CHANDUA KULIANA',
        'OAV DIGDHAR THAKURMUNDA',
        'OAV GARUDABASA BETNOTI',
        'OAV JAMDAPAL BANGIRIPOSHI',
        'OAV JAMIRDIHA BISOI',
        'OAV JHARGAN BAHALDA',
        'OAV JUALIA UDALA',
        'OAV KHICHING SUKRULI',
        'OAV LAKHMANSAHI KHUNTA',
        'OAV LUHASILA BIJATALA',
        'OAV MAHULIA RASOGOVINDPUR',
        'OAV MATIAGARH JASHIPUR',
        'OAV MORADA MORADA',
        'OAV PASNA JAMADA',
        'OAV RANIBHOL BARIPADA',
        'OAV SANJAYDHANPOSI KUSUMI',
        'OAV SANMOUDA RAIRANGPUR',
        'OAV SANSOLE SAMAKHUNTA',
        'OAV SHIRSA SARASKANA',
        'OAV TINGIRIA RARUAN',
        'OAV TITIA GOPABANDHUNAGAR'
    ],
    'Nabarangpur': [
        'OAV FATKI CHANDAHANDI',
        'OAV DONGRIGUDA DABUGAON',
        'OAV JHARIGAON JHARIGAON',
        'OAV MAJHIGUDA KOSAGUMUDA',
        'OAV NANDAHANDI NANDAHANDI',
        'OAV AGNIPUR (HIRLI) NABARANGPUR',
        'OAV PAPADAHANDI PAPADAHANDI',
        'OAV DUMARDIHI RAIGHAR',
        'OAV LAKDIPAL TENTULIKHUNTI',
        'OAV BANGARIPADA UMARKOTE'
    ],
    'Nayagarh': [
        'OAV PANDARSINGAR GANIA',
        'OAV TARANDO KHANDAPADA',
        'OAV NOTAR NAYAGARH',
        'OAV NUAGAON NUAGAON',
        'OAV AKHUPADAR ODAGAON',
        'OAV FATEGARH BHAPUR',
        'OAV DWARAGAON DASAPALLA',
        'OAV BALARAMPUR RANAPUR'
    ],
    'Nuapada': [
        'OAV KESHRAJPUR BODEN',
        'OAV BADI KHARIAR',
        'OAV JHAGRAHI KOMNA',
        'OAV NEGIPALLI NUAPADA',
        'OAV TIMANPUR SINAPALI'
    ],
    'Puri': [
        'OAV BALUKHANDA PURI SADAR',
        'OAV BERBOI DELANG',
        'OAV GOVINDAPUR PIPLI',
        'OAV HANSAPADA NIMAPARA',
        'OAV JAMLAGADA KANASA',
        'OAV KUNJA KAKATPUR',
        'OAV MALUD KRUSHNAPRASAD',
        'OAV SARIFPUR ASTARANGA',
        'OAV SATYABADI',
        'OAV SIPASARUBALI BRAHMAGIRI',
        'OAV TARANGIRA GOP'
    ],
    'Rayagada': [
        'OAV BHALLERY BISAMAKATAK',
        'OAV CHANDRAPUR CHANDRAPUR',
        'OAV GUDARI GUDARI',
        'OAV GUNUPUR GUNUPUR',
        'OAV KALYANSINGHPUR KALYANSINGHPUR',
        'OAV KASHIPUR KASHIPUR',
        'OAV KOLNARA KOLNARA',
        'OAV JUMRUGUDA MUNIGUDA',
        'OAV BHALERI PADMAPUR',
        'OAV RAMANGUDA RAMANGUDA',
        'OAV TADAMABA RAYAGADA'
    ],
    'Sambalpur': [
        'OAV GOVINDPUR BAMARA',
        'OAV BADSINGHARI DHANKAUNDA',
        'OAV CHINIMAHUL JAMANKIRA',
        'OAV KUSUMI JUJUMURA',
        'OAV PARMANPUR KUCHINDA',
        'OAV PENTHABAHĀL NAKTIDEUL',
        'OAV RAMPUR REDHAKHOL',
        'OAV RENGALI RENGALI'
    ],
    'Subarnapur': [
        'OAV BINKA BINKA',
        'OAV RATHAPUR BIRMAHARAJPUR',
        'OAV FATAMUNDA DUNGURIPALI',
        'OAV PIPILIPALI SONEPUR',
        'OAV JAMKANI TARABHA',
        'OAV JHARBAHALI ULUNDA'
    ],
    'Sundargarh': [
        'OAV BABUNUAGAON BANAIGARH',
        'OAV BHOIPALI BARGAON',
        'OAV BUDAKATA KUTRA',
        'OAV GURUNDIA GURUNDIA',
        'OAV JAHARITOLI NUAGAON',
        'OAV KAMALAGA HEMGIRI',
        'OAV KUSUMDIHI KOIRA',
        'OAV LATYHIKATA LATHIKATA',
        'OAV LEPHRIPADA LEPHRIPADA',
        'OAV PARAGAPOSH LAHUNIPARA',
        'OAV RAJGANGPUR RAJGANGPUR',
        'OAV SIMDEGA SUBDEGA',
        'OAV TALASARA BALISANKARA',
        'OAV TALSANKARA SUNDARGARH',
        'OAV TELIPOSH KUARMUNDA',
        'OAV UJALPUR TANGARPALLI',
        'OAV MAHIPANI BISRA',
        'OMAV ROURKELA ROURKELA'
    ]
};

// Global State
const UPI_ID = 'kumaralok952p@okicici';

// Comprehensive Indian States and Districts for CBSE Students
const INDIA_STATE_DISTRICTS = {
    "Odisha": [
        "Angul", "Balangir", "Balasore", "Bargarh", "Bhadrak", "Boudh", "Cuttack", "Deogarh",
        "Dhenkanal", "Gajapati", "Ganjam", "Jagatsinghpur", "Jajapur", "Jharsuguda", "Kalahandi",
        "Kandhamal", "Kendrapara", "Kendujhar", "Khordha (Bhubaneswar)", "Koraput", "Malkangiri",
        "Mayurbhanj", "Nabarangpur", "Nayagarh", "Nuapada", "Puri", "Rayagada", "Sambalpur",
        "Subarnapur", "Sundargarh"
    ],
    "Andhra Pradesh": [
        "Alluri Sitharama Raju", "Anakapalli", "Ananthapuramu", "Annamayya", "Bapatla", "Chittoor",
        "Dr. B.R. Ambedkar Konaseema", "East Godavari", "Eluru", "Guntur", "Kakinada", "Krishna",
        "Kurnool", "Nandyal", "NTR (Vijayawada)", "Palnadu", "Parvathipuram Manyam", "Prakasam",
        "Sri Potti Sriramulu Nellore", "Sri Sathya Sai", "Srikakulam", "Tirupati", "Visakhapatnam",
        "Vizianagaram", "West Godavari", "YSR (Kadapa)"
    ],
    "Assam": [
        "Baksa", "Barpeta", "Biswanath", "Bongaigaon", "Cachar (Silchar)", "Charaideo", "Chirang",
        "Darrang", "Dhemaji", "Dhubri", "Dibrugarh", "Dima Hasao", "Goalpara", "Golaghat",
        "Hailakandi", "Hojai", "Jorhat", "Kamrup Metropolitan (Guwahati)", "Kamrup", "Karbi Anglong",
        "Karimganj", "Kokrajhar", "Lakhimpur", "Majuli", "Morigaon", "Nagaon", "Nalbari", "Sivasagar",
        "Sonitpur (Tezpur)", "South Salmara-Mankachar", "Tinsukia", "Udalguri", "West Karbi Anglong"
    ],
    "Bihar": [
        "Araria", "Arwal", "Aurangabad", "Banka", "Begusarai", "Bhagalpur", "Bhojpur (Arrah)",
        "Buxar", "Darbhanga", "East Champaran (Motihari)", "Gaya", "Gopalganj", "Jamui", "Jehanabad",
        "Kaimur (Bhabua)", "Katihar", "Khagaria", "Kishanganj", "Lakhisarai", "Madhepura", "Madhubani",
        "Munger", "Muzaffarpur", "Nalanda (Bihar Sharif)", "Nawada", "Patna", "Purnia", "Rohtas (Sasaram)",
        "Saharsa", "Samastipur", "Saran (Chhapra)", "Sheikhpura", "Sheohar", "Sitamarhi", "Siwan",
        "Supaul", "Vaishali (Hajipur)", "West Champaran (Bettiah)"
    ],
    "Chhattisgarh": [
        "Balod", "Baloda Bazar", "Balrampur", "Bastar (Jagdalpur)", "Bemetara", "Bijapur", "Bilaspur",
        "Dantewada", "Dhamtari", "Durg", "Gariaband", "Gaurela-Pendra-Marwahi", "Janjgir-Champa",
        "Jashpur", "Kabirdham (Kawardha)", "Kanker", "Khairagarh", "Kondagaon", "Korba", "Koriya",
        "Mahasamund", "Manendragarh", "Mohla-Manpur", "Mungeli", "Narayanpur", "Raigarh", "Raipur",
        "Rajnandgaon", "Sarangarh-Bilaigarh", "Sakti", "Sukma", "Surajpur", "Surguja (Ambikapur)"
    ],
    "Delhi": [
        "Central Delhi", "East Delhi", "New Delhi", "North Delhi", "North East Delhi",
        "North West Delhi", "Shahdara", "South Delhi", "South East Delhi", "South West Delhi", "West Delhi"
    ],
    "Gujarat": [
        "Ahmedabad", "Amreli", "Anand", "Aravalli", "Banaskantha", "Bharuch", "Bhavnagar",
        "Botad", "Chhota Udaipur", "Dahod", "Dang", "Devbhoomi Dwarka", "Gandhinagar", "Gir Somnath",
        "Jamnagar", "Junagadh", "Kheda", "Kutch", "Mahisagar", "Mehsana", "Morbi", "Narmada",
        "Navsari", "Panchmahal", "Patan", "Porbandar", "Rajkot", "Sabarkantha", "Surat",
        "Surendranagar", "Tapi", "Vadodara", "Valsad"
    ],
    "Haryana": [
        "Ambala", "Bhiwani", "Charkhi Dadri", "Faridabad", "Fatehabad", "Gurugram", "Hisar",
        "Jhajjar", "Jind", "Kaithal", "Karnal", "Kurukshetra", "Mahendragarh", "Nuh", "Palwal",
        "Panchkula", "Panipat", "Rewari", "Rohtak", "Sirsa", "Sonipat", "Yamunanagar"
    ],
    "Jharkhand": [
        "Bokaro", "Chatra", "Deoghar", "Dhanbad", "Dumka", "East Singhbhum (Jamshedpur)", "Garhwa",
        "Giridih", "Godda", "Gumla", "Hazaribagh", "Jamtara", "Khunti", "Koderma", "Latehar",
        "Lohardaga", "Pakur", "Palamu (Daltonganj)", "Ramgarh", "Ranchi", "Sahibganj", "Seraikela Kharsawan",
        "Simdega", "West Singhbhum (Chaibasa)"
    ],
    "Karnataka": [
        "Bagalkote", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban", "Bidar",
        "Chamarajanagar", "Chikkaballapura", "Chikkamagaluru", "Chitradurga", "Dakshina Kannada (Mangaluru)",
        "Davanagere", "Dharwad (Hubli)", "Gadag", "Hassan", "Haveri", "Kalaburagi", "Kodagu",
        "Kolar", "Koppal", "Mandya", "Mysuru", "Raichur", "Ramanagara", "Shivamogga", "Tumakuru",
        "Udupi", "Uttara Kannada", "Vijayanagara", "Vijayapura", "Yadgir"
    ],
    "Kerala": [
        "Alappuzha", "Ernakulam (Kochi)", "Idukki", "Kannur", "Kasaragod", "Kollam",
        "Kottayam", "Kozhikode", "Malappuram", "Palakkad", "Pathanamthitta", "Thiruvananthapuram",
        "Thrissur", "Wayanad"
    ],
    "Madhya Pradesh": [
        "Agar Malwa", "Alirajpur", "Anuppur", "Ashoknagar", "Balaghat", "Barwani", "Betul", "Bhind",
        "Bhopal", "Burhanpur", "Chhatarpur", "Chhindwara", "Damoh", "Datia", "Dewas", "Dhar",
        "Dindori", "Guna", "Gwalior", "Harda", "Hoshangabad (Narmadapuram)", "Indore", "Jabalpur",
        "Jhabua", "Katni", "Khandwa", "Khargone", "Mandla", "Mandsaur", "Morena", "Narsinghpur",
        "Neemuch", "Niwari", "Panna", "Raisen", "Rajgarh", "Ratlam", "Rewa", "Sagar", "Satna",
        "Sehore", "Seoni", "Shahdol", "Shajapur", "Sheopur", "Shivpuri", "Sidhi", "Singrauli",
        "Tikamgarh", "Ujjain", "Umaria", "Vidisha"
    ],
    "Maharashtra": [
        "Ahmednagar", "Akola", "Amravati", "Aurangabad (Chhatrapati Sambhajinagar)", "Beed",
        "Bhandara", "Buldhana", "Chandrapur", "Dhule", "Gadchiroli", "Gondia", "Hingoli", "Jalgaon",
        "Jalna", "Kolhapur", "Latur", "Mumbai City", "Mumbai Suburban", "Nagpur", "Nanded",
        "Nandurbar", "Nashik", "Navi Mumbai", "Osmanabad (Dharashiv)", "Palghar", "Parbhani",
        "Pune", "Raigad", "Ratnagiri", "Sangli", "Satara", "Sindhudurg", "Solapur", "Thane",
        "Wardha", "Washim", "Yavatmal"
    ],
    "Punjab": [
        "Amritsar", "Barnala", "Bathinda", "Faridkot", "Fatehgarh Sahib", "Fazilka", "Ferozepur",
        "Gurdaspur", "Hoshiarpur", "Jalandhar", "Kapurthala", "Ludhiana", "Malerkotla", "Mansa",
        "Moga", "Muktsar", "Pathankot", "Patiala", "Rupnagar (Ropar)", "Sahibzada Ajit Singh Nagar (Mohali)",
        "Sangrur", "Shahid Bhagat Singh Nagar (Nawanshahr)", "Tarn Taran"
    ],
    "Rajasthan": [
        "Ajmer", "Alwar", "Banswara", "Baran", "Barmer", "Bharatpur", "Bhilwara", "Bikaner",
        "Bundi", "Chittorgarh", "Churu", "Dausa", "Dholpur", "Dungarpur", "Hanumangarh", "Jaipur",
        "Jaisalmer", "Jalore", "Jhalawar", "Jhunjhunu", "Jodhpur", "Karauli", "Kota", "Nagaur",
        "Pali", "Pratapgarh", "Rajsamand", "Sawai Madhopur", "Sikar", "Sirohi", "Sri Ganganagar",
        "Tonk", "Udaipur"
    ],
    "Tamil Nadu": [
        "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri", "Dindigul",
        "Erode", "Kallakurichi", "Kanchipuram", "Kanyakumari", "Karur", "Krishnagiri", "Madurai",
        "Mayiladuthurai", "Nagapattinam", "Namakkal", "Nilgiris", "Perambalur", "Pudukkottai",
        "Ramanathapuram", "Ranipet", "Salem", "Sivaganga", "Tenkasi", "Thanjavur", "Theni",
        "Thoothukudi", "Tiruchirappalli", "Tirunelveli", "Tirupathur", "Tiruppur", "Tiruvallur",
        "Tiruvannamalai", "Tiruvarur", "Vellore", "Viluppuram", "Virudhunagar"
    ],
    "Telangana": [
        "Adilabad", "Bhadradri Kothagudem", "Hanamkonda", "Hyderabad", "Jagtial", "Jangaon",
        "Jayashankar Bhupalpally", "Jogulamba Gadwal", "Kamareddy", "Karimnagar", "Khammam",
        "Kumuram Bheem Asifabad", "Mahabubabad", "Mahbubnagar", "Mancherial", "Medak",
        "Medchal-Malkajgiri", "Mulugu", "Nagarkurnool", "Nalgonda", "Narayanpet", "Nirmal",
        "Nizamabad", "Peddapalli", "Rajanna Sircilla", "Ranga Reddy", "Sangareddy", "Siddipet",
        "Suryapet", "Vikarabad", "Wanaparthy", "Warangal", "Yadadri Bhuvanagiri"
    ],
    "Uttar Pradesh": [
        "Agra", "Aligarh", "Ambedkar Nagar", "Amethi", "Amroha", "Auraiya", "Ayodhya", "Azamgarh",
        "Baghpat", "Bahraich", "Ballia", "Balrampur", "Banda", "Barabanki", "Bareilly", "Basti",
        "Bhadohi", "Bijnor", "Budaun", "Bulandshahr", "Chandauli", "Chitrakoot", "Deoria", "Etah",
        "Etawah", "Farrukhabad", "Fatehpur", "Firozabad", "Gautam Buddha Nagar (Noida)", "Ghaziabad",
        "Ghazipur", "Gonda", "Gorakhpur", "Hamirpur", "Hapur", "Hardoi", "Hathras", "Jalaun",
        "Jaunpur", "Jhansi", "Kannauj", "Kanpur Dehat", "Kanpur Nagar", "Kasganj", "Kaushambi",
        "Kheri", "Kushinagar", "Lalitpur", "Lucknow", "Maharajganj", "Mahoba", "Mainpuri", "Mathura",
        "Mau", "Meerut", "Mirzapur", "Moradabad", "Muzaffarnagar", "Pilibhit", "Pratapgarh",
        "Prayagraj (Allahabad)", "Raebareli", "Rampur", "Saharanpur", "Sambhal", "Sant Kabir Nagar",
        "Shahjahanpur", "Shamli", "Shravasti", "Siddharthnagar", "Sitapur", "Sonbhadra", "Sultanpur",
        "Unnao", "Varanasi"
    ],
    "Uttarakhand": [
        "Almora", "Bageshwar", "Chamoli", "Champawat", "Dehradun", "Haridwar", "Nainital",
        "Pauri Garhwal", "Pithoragarh", "Rudraprayag", "Tehri Garhwal", "Udham Singh Nagar", "Uttarkashi"
    ],
    "West Bengal": [
        "Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Dakshin Dinajpur", "Darjeeling",
        "Hooghly", "Howrah", "Jalpaiguri", "Jhargram", "Kalimpong", "Kolkata", "Malda",
        "Murshidabad", "Nadia", "North 24 Parganas", "Paschim Bardhaman", "Paschim Medinipur",
        "Purba Bardhaman", "Purba Medinipur", "Purulia", "Siliguri", "South 24 Parganas", "Uttar Dinajpur"
    ],
    "Other State / UT": [
        "Arunachal Pradesh", "Goa", "Himachal Pradesh", "Jammu and Kashmir", "Ladakh", "Manipur",
        "Meghalaya", "Mizoram", "Nagaland", "Sikkim", "Tripura", "Chandigarh", "Puducherry", "Other District"
    ]
};

// --- Live Platform Dynamic Statistics & Real-Time Counter ---
window._liveStudentCount = 12;
window._liveDistricts = new Set(['Balasore', 'Angul', 'Bhadrak', 'Boudh', 'Cuttack']);

function animateCounter(element, target, duration = 1000, suffix = '') {
    if (!element || isNaN(target)) return;
    const start = 0;
    const startTime = performance.now();
    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        const currentVal = Math.round(start + (target - start) * easeProgress);
        element.textContent = currentVal.toLocaleString() + suffix;
        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            element.textContent = target.toLocaleString() + suffix;
        }
    }
    requestAnimationFrame(update);
}

async function initPlatformStats() {
    const statEnrolled = document.getElementById('statEnrolled');
    const statDistricts = document.getElementById('statDistricts');
    const statLessons = document.getElementById('statLessons');

    try {
        const res = await fetch(`${API_BASE}/api/stats`).catch(() => null);
        if (res && res.ok) {
            const stats = await res.json().catch(() => null);
            if (stats && typeof stats.totalStudents === 'number') {
                window._liveStudentCount = stats.totalStudents;
                window._liveDistricts = new Set(Array.isArray(stats.districts) ? stats.districts : []);
                if (statEnrolled) animateCounter(statEnrolled, window._liveStudentCount, 1200);
                if (statDistricts) animateCounter(statDistricts, Number(stats.districtCount) || window._liveDistricts.size, 1000);
                if (statLessons && typeof stats.totalLessons === 'number') {
                    animateCounter(statLessons, stats.totalLessons, 1000, '+');
                }
            }
        }
    } catch (err) {
        console.warn('Live stats fetch note:', err);
    }
}

function notifyEnrollmentStatUpdate(city) {
    if (typeof window._liveStudentCount === 'number') {
        window._liveStudentCount++;
    } else {
        window._liveStudentCount = 13;
    }
    const statEnrolled = document.getElementById('statEnrolled');
    if (statEnrolled) {
        statEnrolled.textContent = window._liveStudentCount.toLocaleString();
        statEnrolled.style.transition = 'transform 0.4s ease, color 0.4s ease';
        statEnrolled.style.transform = 'scale(1.25)';
        statEnrolled.style.color = '#16a34a';
        setTimeout(() => {
            statEnrolled.style.transform = 'scale(1)';
            statEnrolled.style.color = '';
        }, 800);
    }
    if (city && window._liveDistricts) {
        window._liveDistricts.add(city);
        const statDistricts = document.getElementById('statDistricts');
        if (statDistricts) {
            statDistricts.textContent = window._liveDistricts.size;
        }
    }
}

const MERCHANT_NAME = 'OAV Mantra Classes';
const REGISTRATION_FEE = 500;
let currentEnrollmentId = '';
let currentStudentName = '';
let currentStudentMobile = '';

// DOM References
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mainNav = document.getElementById('mainNav');
const getStartedBtn = document.getElementById('getStartedBtn');
const ctaBtn = document.getElementById('ctaBtn');
const aboutEnrollBtn = document.getElementById('aboutEnrollBtn');
const enrollmentModal = document.getElementById('enrollmentModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const enrollmentForm = document.getElementById('enrollmentForm');
const successMessage = document.getElementById('successMessage');
const successMessageText = document.getElementById('successMessageText');
const proceedToPaymentBtn = document.getElementById('proceedToPaymentBtn');

const paymentModal = document.getElementById('paymentModal');
const closePaymentBtn = document.getElementById('closePaymentBtn');
const paymentForm = document.getElementById('paymentForm');
const submitPaymentBtn = document.getElementById('submitPaymentBtn');
const quickUpiPaymentBtn = document.getElementById('quickUpiPaymentBtn');
const paymentQrCode = document.getElementById('paymentQrCode');
const paymentSuccessMessage = document.getElementById('paymentSuccessMessage');
const confirmationDetails = document.getElementById('confirmationDetails');

const citySelect = document.getElementById('city');
const schoolTypeSelect = document.getElementById('schoolType');
const schoolGroup = document.getElementById('schoolGroup');
const schoolSelect = document.getElementById('school');
const oavDistrictGroup = document.getElementById('oavDistrictGroup');
const cbseStateGroup = document.getElementById('cbseStateGroup');
const cbseStateSelect = document.getElementById('cbseState');
const cbseDistrictGroup = document.getElementById('cbseDistrictGroup');
const cbseDistrictSelect = document.getElementById('cbseDistrict');
const cbseSchoolGroup = document.getElementById('cbseSchoolGroup');
const cbseSchoolName = document.getElementById('cbseSchoolName');
const enrollmentIdField = document.getElementById('enrollmentId');
const studentNamePaymentField = document.getElementById('studentNamePayment');
const toastContainer = document.getElementById('toastContainer');

// --- Toast Notification System ---
function showToast(message, type = 'info') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const iconMap = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };

    toast.innerHTML = `<i class="fas ${iconMap[type] || 'fa-info-circle'}"></i> <span>${escapeHtml(message)}</span>`;
    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(50px)';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// --- Page Initialization ---
let paymentScreenshotData = null; // Stores compressed base64 screenshot

document.addEventListener('DOMContentLoaded', async () => {
    // Set default payment date to today
    const pDateField = document.getElementById('paymentDate');
    if (pDateField) pDateField.valueAsDate = new Date();

    // --- Payment Screenshot Upload Handler ---
    const screenshotInput = document.getElementById('paymentScreenshot');
    const screenshotUploadArea = document.getElementById('screenshotUploadArea');
    const screenshotPreview = document.getElementById('screenshotPreview');
    const screenshotPreviewImg = document.getElementById('screenshotPreviewImg');
    const removeScreenshotBtn = document.getElementById('removeScreenshotBtn');

    if (screenshotInput) {
        screenshotInput.addEventListener('change', function () {
            const file = this.files[0];
            if (!file) return;

            if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
                showToast('Please upload a valid JPG, PNG, or WebP screenshot.', 'warning');
                this.value = '';
                return;
            }

            if (file.size > 5 * 1024 * 1024) {
                showToast('Screenshot file is too large. Maximum size is 5 MB.', 'warning');
                this.value = '';
                return;
            }

            // Compress and preview the screenshot
            const reader = new FileReader();
            reader.onerror = function () {
                showToast('Could not read the selected image file. Please try another screenshot.', 'error');
                screenshotInput.value = '';
            };
            reader.onload = function (e) {
                const img = new Image();
                img.onerror = function () {
                    showToast('The selected file is corrupted or not a valid image.', 'error');
                    screenshotInput.value = '';
                };
                img.onload = function () {
                    const canvas = document.createElement('canvas');
                    const maxWidth = 1200;
                    const maxHeight = 1200;
                    let width = img.width;
                    let height = img.height;

                    if (width > maxWidth || height > maxHeight) {
                        const ratio = Math.min(maxWidth / width, maxHeight / height);
                        width = Math.round(width * ratio);
                        height = Math.round(height * ratio);
                    }

                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);

                    paymentScreenshotData = canvas.toDataURL('image/jpeg', 0.82);

                    if (screenshotPreviewImg) screenshotPreviewImg.src = paymentScreenshotData;
                    if (screenshotPreview) screenshotPreview.style.display = 'block';
                    if (screenshotUploadArea) screenshotUploadArea.style.display = 'none';

                    showToast('Payment screenshot attached successfully!', 'success');
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        });

        // Drag and drop support
        if (screenshotUploadArea) {
            screenshotUploadArea.addEventListener('dragover', function (e) {
                e.preventDefault();
                this.style.borderColor = '#2563eb';
                this.style.background = '#eff6ff';
            });
            screenshotUploadArea.addEventListener('dragleave', function () {
                this.style.borderColor = '#cbd5e1';
                this.style.background = '#f8fafc';
            });
            screenshotUploadArea.addEventListener('drop', function (e) {
                e.preventDefault();
                this.style.borderColor = '#cbd5e1';
                this.style.background = '#f8fafc';
                const files = e.dataTransfer.files;
                if (files.length > 0) {
                    screenshotInput.files = files;
                    screenshotInput.dispatchEvent(new Event('change'));
                }
            });
        }
    }

    if (removeScreenshotBtn) {
        removeScreenshotBtn.addEventListener('click', function () {
            paymentScreenshotData = null;
            if (screenshotInput) screenshotInput.value = '';
            if (screenshotPreview) screenshotPreview.style.display = 'none';
            if (screenshotUploadArea) screenshotUploadArea.style.display = '';
            showToast('Screenshot removed.', 'info');
        });
    }

    // Check active session once (updates nav CTA & auto-redirects active students unless ?stay=1 / ?home=1 / #enroll)
    await checkActiveSessionAndAutoLaunch();

    // Load Announcements
    await loadAnnouncements();

    // Setup FAQ Accordion
    setupFaqAccordion();

    // Setup Class & Subject Quick-Enrollment Triggers
    setupEnrollmentTriggers();

    // Auto-open enrollment modal if linked directly via #enrollmentSection or #enroll
    if (window.location.hash === '#enrollmentSection' || window.location.hash === '#enroll' || window.location.search.includes('enroll=1')) {
        setTimeout(() => openEnrollmentModal(), 150);
    }
});

const API_BASE = (function () {
    if (window.location.protocol === 'file:') return 'http://localhost:3000';
    if (window.location.hostname === 'localhost' && window.location.port && window.location.port !== '3000') return 'http://localhost:3000';
    if (window.location.hostname === '127.0.0.1' && window.location.port && window.location.port !== '3000') return 'http://127.0.0.1:3000';
    return '';
})();

// --- Dynamic Session Check & Optional Auto-Launch ---
async function checkActiveSessionAndAutoLaunch() {
    try {
        const res = await fetch(`${API_BASE}/api/student/me`, { credentials: 'include' });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data || !data.authenticated || !data.student) return;

        const authSlot = document.getElementById('authNavSlot');
        if (authSlot) {
            authSlot.innerHTML = `
                <a href="dashboard.html" class="nav-cta" style="background:#10b981 !important; color:#ffffff !important; display:inline-flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(16,185,129,0.4);">
                    <i class="fas fa-user-graduate"></i> My Dashboard (${escapeHtml(data.student.full_name.split(' ')[0])})
                </a>
            `;
        }

        const q = window.location.search;
        const h = window.location.hash;
        if (q.includes('home=') || q.includes('stay=') || q.includes('noredirect=') || q.includes('preview=') || q.includes('enroll=') || h === '#enrollmentSection' || h === '#enroll') {
            return;
        }
        if (data.student.status === 'active' || data.student.status === 'verified') {
            try { localStorage.setItem('oav_current_student', JSON.stringify(data.student)); } catch (_) { }
            window.location.replace('dashboard.html');
        }
    } catch (e) {
        // Continue silently
    }
}

// --- Load Announcements ---
async function loadAnnouncements() {
    const textEl = document.getElementById('announcementText');
    if (!textEl) return;
    const fallbackNotice = `<i class="fas fa-bell"></i> Live interactive classes for Classes VI - X are active. Enroll or log in to join!`;
    try {
        const res = await fetch(`${API_BASE}/api/announcements`);
        if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data.announcements || []);
            if (list.length > 0) {
                const latest = list[0];
                textEl.innerHTML = `<i class="fas fa-bullhorn"></i> <strong>${escapeHtml(latest.title)}:</strong> ${escapeHtml(latest.message)}`;
                return;
            }
        }
        textEl.innerHTML = fallbackNotice;
    } catch (e) {
        textEl.innerHTML = fallbackNotice;
    }
}


// --- Mobile Menu Toggle ---
if (mobileMenuBtn && mainNav) {
    mobileMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        mainNav.classList.toggle('active');
        mobileMenuBtn.innerHTML = mainNav.classList.contains('active')
            ? '<i class="fas fa-times"></i>'
            : '<i class="fas fa-bars"></i>';
    });

    // Close menu when clicking nav links
    document.querySelectorAll('#mainNav a').forEach(link => {
        link.addEventListener('click', () => {
            mainNav.classList.remove('active');
            mobileMenuBtn.innerHTML = '<i class="fas fa-bars"></i>';
        });
    });

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
        if (mainNav.classList.contains('active') && !mainNav.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
            mainNav.classList.remove('active');
            mobileMenuBtn.innerHTML = '<i class="fas fa-bars"></i>';
        }
    });
}

// --- FAQ Accordion ---
function setupFaqAccordion() {
    document.querySelectorAll('.faq-question').forEach(q => {
        q.addEventListener('click', function () {
            const item = this.parentElement;
            const wasActive = item.classList.contains('active');
            document.querySelectorAll('.faq-item').forEach(i => i.classList.remove('active'));
            if (!wasActive) item.classList.add('active');
        });
    });
}

// --- Enrollment Triggers for Classes & Subjects ---
function setupEnrollmentTriggers() {
    // Buttons to open modal
    [getStartedBtn, ctaBtn, aboutEnrollBtn].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', () => openEnrollmentModal());
        }
    });

    // Class Explorer buttons
    document.querySelectorAll('.enroll-class-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const targetClass = this.getAttribute('data-class');
            openEnrollmentModal(targetClass);
        });
    });

    // Subject Enroll buttons
    document.querySelectorAll('.subject-enroll-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const subject = this.getAttribute('data-subject');
            openEnrollmentModal(null, subject);
        });
    });
}

function openEnrollmentModal(preselectClass = null, preselectSubject = null) {
    if (preselectClass) {
        const classSelect = document.getElementById('studentClass');
        if (classSelect) classSelect.value = preselectClass;
    }
    if (preselectSubject) {
        showToast(`Selected Subject: ${preselectSubject}. Please fill in student details below.`, 'info');
    }
    enrollmentModal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

// Close Modal Events
if (closeModalBtn) {
    closeModalBtn.addEventListener('click', closeEnrollmentModal);
}
if (closePaymentBtn) {
    closePaymentBtn.addEventListener('click', () => {
        if (paymentModal) paymentModal.classList.remove('active');
        document.body.style.overflow = 'auto';
        resetEnrollmentForm();
    });
}

[enrollmentModal, paymentModal].forEach(modal => {
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
                document.body.style.overflow = 'auto';
                resetEnrollmentForm();
            }
        });
    }
});

// Reset Enrollment & Payment Modal State
function resetEnrollmentForm() {
    if (enrollmentForm) {
        enrollmentForm.reset();
        enrollmentForm.style.display = 'block';
    }
    const successMsg = document.getElementById('successMessage');
    if (successMsg) successMsg.style.display = 'none';

    if (paymentForm) {
        paymentForm.reset();
        paymentForm.style.display = 'block';
        const pDateField = document.getElementById('paymentDate');
        if (pDateField) pDateField.valueAsDate = new Date();
    }
    if (paymentSuccessMessage) paymentSuccessMessage.style.display = 'none';
    paymentScreenshotData = null;
    const sInput = document.getElementById('paymentScreenshot');
    const sPrev = document.getElementById('screenshotPreview');
    const sArea = document.getElementById('screenshotUploadArea');
    if (sInput) sInput.value = '';
    if (sPrev) sPrev.style.display = 'none';
    if (sArea) sArea.style.display = '';

    if (citySelect) citySelect.required = true;
    if (schoolGroup) schoolGroup.style.display = 'none';
    if (schoolSelect) {
        schoolSelect.innerHTML = '<option value="">Select School</option>';
        schoolSelect.required = false;
    }
    if (oavDistrictGroup) oavDistrictGroup.style.display = 'block';
    if (cbseStateGroup) cbseStateGroup.style.display = 'none';
    if (cbseDistrictGroup) cbseDistrictGroup.style.display = 'none';
    if (cbseSchoolGroup) cbseSchoolGroup.style.display = 'none';
    if (cbseStateSelect) cbseStateSelect.value = '';
    if (cbseDistrictSelect) cbseDistrictSelect.innerHTML = '<option value="">Select District</option>';
    if (cbseSchoolName) cbseSchoolName.value = '';

    // Clear all errors
    document.querySelectorAll('.error-message').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.form-control').forEach(el => el.classList.remove('error'));
}

function closeEnrollmentModal() {
    enrollmentModal.classList.remove('active');
    document.body.style.overflow = 'auto';
    resetEnrollmentForm();
}

// --- School Type, State & District Dynamic Filtering ---
function populateCbseStates() {
    if (!cbseStateSelect) return;
    cbseStateSelect.innerHTML = '<option value="">Select State</option>';
    const states = Object.keys(INDIA_STATE_DISTRICTS);
    states.forEach(st => {
        const opt = document.createElement('option');
        opt.value = st;
        opt.textContent = st;
        cbseStateSelect.appendChild(opt);
    });
}

function updateCbseDistricts() {
    if (!cbseDistrictSelect) return;
    const selectedState = cbseStateSelect ? cbseStateSelect.value : '';
    cbseDistrictSelect.innerHTML = '<option value="">Select District</option>';

    if (selectedState && INDIA_STATE_DISTRICTS[selectedState]) {
        if (cbseDistrictGroup) cbseDistrictGroup.style.display = 'block';
        INDIA_STATE_DISTRICTS[selectedState].forEach(dist => {
            const opt = document.createElement('option');
            opt.value = dist;
            opt.textContent = dist;
            cbseDistrictSelect.appendChild(opt);
        });
        if (cbseSchoolGroup) cbseSchoolGroup.style.display = 'block';
    } else {
        if (cbseDistrictGroup) cbseDistrictGroup.style.display = 'none';
        if (cbseSchoolGroup) cbseSchoolGroup.style.display = 'none';
    }
}

function updateSchoolOptions() {
    const type = schoolTypeSelect ? schoolTypeSelect.value : '';

    if (type === 'CBSE') {
        if (oavDistrictGroup) oavDistrictGroup.style.display = 'none';
        if (schoolGroup) schoolGroup.style.display = 'none';
        if (citySelect) citySelect.required = false;
        if (schoolSelect) schoolSelect.required = false;

        if (cbseStateGroup) {
            cbseStateGroup.style.display = 'block';
            if (cbseStateSelect && cbseStateSelect.options.length <= 1) {
                populateCbseStates();
            }
        }
        updateCbseDistricts();
    } else if (type === 'OAV') {
        if (cbseStateGroup) cbseStateGroup.style.display = 'none';
        if (cbseDistrictGroup) cbseDistrictGroup.style.display = 'none';
        if (cbseSchoolGroup) cbseSchoolGroup.style.display = 'none';
        if (oavDistrictGroup) oavDistrictGroup.style.display = 'block';
        if (citySelect) citySelect.required = true;

        const selectedCity = citySelect ? citySelect.value : '';
        if (schoolSelect) schoolSelect.innerHTML = '<option value="">Select School</option>';

        if (selectedCity && schoolData[selectedCity]) {
            if (schoolGroup) schoolGroup.style.display = 'block';
            schoolData[selectedCity].forEach(sch => {
                const opt = document.createElement('option');
                opt.value = sch;
                opt.textContent = sch;
                schoolSelect.appendChild(opt);
            });
            if (schoolSelect) schoolSelect.required = true;
        } else {
            if (schoolGroup) schoolGroup.style.display = 'none';
            if (schoolSelect) schoolSelect.required = false;
        }
    } else {
        if (oavDistrictGroup) oavDistrictGroup.style.display = 'block';
        if (schoolGroup) schoolGroup.style.display = 'none';
        if (cbseStateGroup) cbseStateGroup.style.display = 'none';
        if (cbseDistrictGroup) cbseDistrictGroup.style.display = 'none';
        if (cbseSchoolGroup) cbseSchoolGroup.style.display = 'none';
    }
}

if (citySelect) citySelect.addEventListener('change', updateSchoolOptions);
if (schoolTypeSelect) schoolTypeSelect.addEventListener('change', updateSchoolOptions);
if (cbseStateSelect) cbseStateSelect.addEventListener('change', updateCbseDistricts);

// --- Form Validation Functions ---
function validateName(name) {
    const trimmed = name.trim();
    return trimmed.length >= 2 && trimmed.length <= 80 && /^[A-Za-z .'-]+$/.test(trimmed);
}
function validateMobile(mobile) {
    return /^[6-9]\d{9}$/.test(mobile);
}
function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showError(elementId, messageId, show = true) {
    const element = document.getElementById(elementId);
    const msg = document.getElementById(messageId);
    if (element) {
        if (show) element.classList.add('error');
        else element.classList.remove('error');
    }
    if (msg) {
        if (show) msg.classList.add('show');
        else msg.classList.remove('show');
    }
}

function generateEnrollmentId() {
    const timestamp = Date.now().toString().slice(-6);
    const randomStr = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `OAV-${timestamp}-${randomStr}`;
}


// Real-time error clearing when student fixes form input
['studentName', 'mobileNumber', 'email', 'studentClass', 'schoolType', 'city', 'school', 'cbseState', 'cbseDistrict'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
        const clear = () => {
            el.classList.remove('error');
            let errId = id + 'Error';
            if (id === 'studentName') errId = 'nameError';
            if (id === 'mobileNumber') errId = 'mobileError';
            const err = document.getElementById(errId);
            if (err) err.classList.remove('show');
        };
        el.addEventListener('input', clear);
        el.addEventListener('change', clear);
    }
});

// --- Enrollment Form Submission ---
if (enrollmentForm) {
    enrollmentForm.addEventListener('submit', async function (e) {
        e.preventDefault();

        const name = document.getElementById('studentName').value.trim();
        const mobile = document.getElementById('mobileNumber').value.trim();
        const email = document.getElementById('email').value.trim();
        const schoolType = schoolTypeSelect ? schoolTypeSelect.value : '';
        const studentClass = document.getElementById('studentClass').value;
        const city = citySelect ? citySelect.value : '';
        const school = schoolSelect ? schoolSelect.value : '';

        // Reset all errors
        showError('studentName', 'nameError', false);
        showError('mobileNumber', 'mobileError', false);
        showError('email', 'emailError', false);
        showError('schoolType', 'schoolTypeError', false);
        showError('studentClass', 'classError', false);
        showError('city', 'cityError', false);
        showError('school', 'schoolError', false);
        showError('cbseState', 'cbseStateError', false);
        showError('cbseDistrict', 'cbseDistrictError', false);

        let isValid = true;
        if (!validateName(name)) { showError('studentName', 'nameError', true); isValid = false; }
        if (!validateMobile(mobile)) { showError('mobileNumber', 'mobileError', true); isValid = false; }
        if (!validateEmail(email)) { showError('email', 'emailError', true); isValid = false; }
        if (!schoolType) { showError('schoolType', 'schoolTypeError', true); isValid = false; }
        if (!studentClass) { showError('studentClass', 'classError', true); isValid = false; }

        let finalCity = '';
        let finalSchool = '';

        if (schoolType === 'OAV') {
            if (!city) { showError('city', 'cityError', true); isValid = false; }
            if (!school) { showError('school', 'schoolError', true); isValid = false; }
            finalCity = city;
            finalSchool = school;
        } else if (schoolType === 'CBSE') {
            const cbseState = cbseStateSelect ? cbseStateSelect.value : '';
            const cbseDistrict = cbseDistrictSelect ? cbseDistrictSelect.value : '';
            const cbseSchool = cbseSchoolName ? cbseSchoolName.value.trim() : '';

            if (!cbseState) { showError('cbseState', 'cbseStateError', true); isValid = false; }
            if (!cbseDistrict) { showError('cbseDistrict', 'cbseDistrictError', true); isValid = false; }
            finalCity = cbseDistrict ? (cbseDistrict + ', ' + cbseState) : cbseState;
            finalSchool = cbseSchool || 'CBSE School';
        } else {
            finalCity = city;
            finalSchool = school || 'General School';
        }

        if (!isValid) {
            showToast('Please fix the errors in the form before submitting.', 'warning');
            return;
        }

        const submitBtn = this.querySelector('.submit-btn');
        const origText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';
        submitBtn.disabled = true;

        currentEnrollmentId = generateEnrollmentId();
        currentStudentName = name;
        currentStudentMobile = mobile;

        const payload = {
            enrollmentId: currentEnrollmentId,
            name,
            mobile,
            email,
            schoolType,
            class: studentClass,
            city: finalCity,
            school: finalSchool
        };

        try {
            const res = await fetch(`${API_BASE}/api/enroll`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                const data = await res.json();
                if (data.enrollmentId) currentEnrollmentId = data.enrollmentId;
            } else {
                const data = await res.json().catch(() => ({}));
                if (res.status !== 404 && res.status !== 502) {
                    console.error('Enrollment API error:', res.status, data);
                    const serverError = data && typeof data.error === 'string' ? data.error.trim() : '';
                    const msg = serverError
                        ? serverError
                        : (res.status >= 500
                            ? `Enrollment service error (HTTP ${res.status}). Please try again in a minute or call +91 89175 31123.`
                            : 'Please check your enrollment details and try again.');
                    showToast(msg, 'error');
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = origText;
                    }
                    return;
                }
                console.warn('Backend enrollment note:', data.error);
            }
        } catch (netErr) {
            console.info('Backend unreachable, saving enrollment locally:', netErr.message);
        }

        // Save student locally as well for offline resilience
        try {
            const localStudents = JSON.parse(localStorage.getItem('oav_students') || '[]');
            localStudents.push({ ...payload, status: 'pending_payment', createdAt: new Date().toISOString() });
            localStorage.setItem('oav_students', JSON.stringify(localStudents));
            localStorage.setItem('oav_current_student', JSON.stringify({
                enrollment_id: currentEnrollmentId,
                full_name: name,
                mobile,
                email,
                student_class: studentClass,
                city: finalCity,
                school: payload.school,
                status: 'pending_payment'
            }));
        } catch (e) { }

        // Send real-time enrollment notification to admin email
        if (typeof NotificationService !== 'undefined' && NotificationService.sendEnrollmentNotification) {
            NotificationService.sendEnrollmentNotification(payload);
        }

        // Success state
        enrollmentForm.style.display = 'none';
        successMessage.style.display = 'block';
        successMessageText.innerHTML = `
            <div style="background: #f8fafc; border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 16px; margin: 16px 0; text-align: left; font-size: 0.95rem; line-height: 1.8;">
                <strong>Enrollment ID:</strong> <span style="color: var(--secondary); font-family: monospace; font-size: 1.1rem; font-weight: 800;">${escapeHtml(currentEnrollmentId)}</span><br>
                <strong>Student:</strong> ${escapeHtml(name)}<br>
                <strong>Class:</strong> Class ${escapeHtml(studentClass)} (${escapeHtml(payload.city)})<br>
                <strong>Registration Fee:</strong> <span style="color: var(--accent); font-weight: 800;">₹500</span>
            </div>
            <p style="color: var(--text-muted); font-size: 0.9rem;">Your details are recorded. Click below to complete fee verification.</p>
        `;

        showToast('Enrollment details saved! Proceed to payment.', 'success');
        notifyEnrollmentStatUpdate(finalCity);
        submitBtn.innerHTML = origText;
        submitBtn.disabled = false;
    });
}

// Proceed to payment from enrollment success
if (proceedToPaymentBtn) {
    proceedToPaymentBtn.addEventListener('click', () => {
        enrollmentModal.classList.remove('active');
        if (enrollmentIdField) enrollmentIdField.value = currentEnrollmentId;
        if (studentNamePaymentField) studentNamePaymentField.value = currentStudentName;

        renderPaymentQrCode();

        setTimeout(() => {
            paymentModal.classList.add('active');
        }, 200);
    });
}

// Payment method options toggle
document.querySelectorAll('.payment-option').forEach(opt => {
    opt.addEventListener('click', function () {
        document.querySelectorAll('.payment-option').forEach(o => o.classList.remove('selected'));
        this.classList.add('selected');
        const method = this.getAttribute('data-method');

        const quickDiv = document.getElementById('quickUpiDetails');
        const qrDiv = document.getElementById('qrDetails');
        if (method === 'quickupi') {
            if (quickDiv) quickDiv.style.display = 'block';
            if (qrDiv) qrDiv.style.display = 'none';
        } else {
            if (quickDiv) quickDiv.style.display = 'none';
            if (qrDiv) qrDiv.style.display = 'block';
        }
    });
});

// Render Dynamic Payment QR Code
function renderPaymentQrCode() {
    if (!paymentQrCode || typeof QRCode === 'undefined') return;
    paymentQrCode.replaceChildren();
    const note = `OAV Registration ${currentEnrollmentId}`;
    const upiUrl = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(MERCHANT_NAME)}&am=500&tn=${encodeURIComponent(note)}&cu=INR`;
    new QRCode(paymentQrCode, {
        text: upiUrl,
        width: 170,
        height: 170,
        correctLevel: QRCode.CorrectLevel.M
    });
}

// Copy UPI ID button
document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', function () {
        const text = this.getAttribute('data-text');
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(() => {
                showToast('UPI ID copied to clipboard!', 'success');
            }).catch(() => {
                showToast('Could not copy automatically. UPI ID: ' + text, 'info');
            });
        } else {
            showToast('UPI ID: ' + text, 'info');
        }
    });
});

// Launch Quick UPI app button
if (quickUpiPaymentBtn) {
    quickUpiPaymentBtn.addEventListener('click', () => {
        const note = `Registration for ${currentStudentName} (${currentEnrollmentId})`;
        const upiUrl = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(MERCHANT_NAME)}&am=500&tn=${encodeURIComponent(note)}&cu=INR`;
        window.location.href = upiUrl;
    });
}

// Payment Form Submit
if (paymentForm) {
    paymentForm.addEventListener('submit', async function (e) {
        e.preventDefault();

        const tx = document.getElementById('transactionId').value.trim();
        const pDate = document.getElementById('paymentDate').value;
        const selectedOpt = document.querySelector('.payment-option.selected');
        const method = selectedOpt ? selectedOpt.getAttribute('data-method') : 'quickupi';

        const hasTx = tx && tx.length >= 5;
        const hasScreenshot = Boolean(paymentScreenshotData);

        // ENFORCEMENT: Student CANNOT proceed without Transaction ID OR Payment Screenshot
        if (!hasTx && !hasScreenshot) {
            showToast('⚠️ Payment proof required: You must enter your Transaction / UTR ID OR upload a Payment Screenshot. You cannot proceed without providing at least one proof.', 'error');
            const txInput = document.getElementById('transactionId');
            if (txInput) {
                txInput.focus();
                txInput.style.borderColor = '#ef4444';
                setTimeout(() => { txInput.style.borderColor = ''; }, 3000);
            }
            const uploadArea = document.getElementById('screenshotUploadArea');
            if (uploadArea) {
                uploadArea.style.borderColor = '#ef4444';
                setTimeout(() => { uploadArea.style.borderColor = '#cbd5e1'; }, 3000);
            }
            return;
        }

        const origText = submitPaymentBtn.innerHTML;
        submitPaymentBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting Payment...';
        submitPaymentBtn.disabled = true;

        let driveFileUrl = '';
        let driveUploaded = false;
        try {
            const res = await fetch(`${API_BASE}/api/payments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    enrollmentId: currentEnrollmentId,
                    studentName: currentStudentName,
                    transactionId: tx || '',
                    paymentScreenshot: paymentScreenshotData || '',
                    paymentDate: pDate,
                    paymentMethod: method
                })
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (res.status === 404 || res.status === 502) {
                    console.warn('Backend payment route unavailable, continuing with client-side fallback');
                } else {
                    showToast(data.error || 'Failed to submit payment. Please verify your details.', 'error');
                    submitPaymentBtn.innerHTML = origText;
                    submitPaymentBtn.disabled = false;
                    return;
                }
            } else {
                driveFileUrl = data.driveFileUrl || '';
                driveUploaded = Boolean(data.driveUploaded || driveFileUrl);
            }
        } catch (netErr) {
            console.info('Backend unreachable, saving payment claim locally:', netErr.message);
        }

        // Save payment claim locally for offline verification
        try {
            const localPayments = JSON.parse(localStorage.getItem('oav_payments') || '[]');
            localPayments.push({
                enrollment_id: currentEnrollmentId,
                transaction_id: tx || '',
                payment_screenshot: paymentScreenshotData || '',
                amount: 500,
                payment_date: pDate,
                payment_method: method,
                status: 'pending_verification'
            });
            localStorage.setItem('oav_payments', JSON.stringify(localPayments));

            // Update current student status to payment_review (pending admin approval)
            const studentStr = localStorage.getItem('oav_current_student');
            if (studentStr) {
                const st = JSON.parse(studentStr);
                st.status = 'payment_review';
                localStorage.setItem('oav_current_student', JSON.stringify(st));
            }
        } catch (e) { }

        // Send real-time payment claim notification to admin email
        if (typeof NotificationService !== 'undefined' && NotificationService.sendPaymentNotification) {
            NotificationService.sendPaymentNotification({
                enrollmentId: currentEnrollmentId,
                studentName: currentStudentName,
                transactionId: tx || '(Screenshot attached)',
                hasScreenshot: hasScreenshot,
                paymentScreenshot: driveUploaded ? '' : (paymentScreenshotData || ''),
                driveFileUrl: driveFileUrl,
                paymentDate: pDate,
                paymentMethod: method
            });
        }

        paymentForm.style.display = 'none';
        paymentSuccessMessage.style.display = 'block';
        confirmationDetails.innerHTML = `
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:18px; margin-bottom:16px; text-align:left; font-size:0.92rem; line-height:1.7;">
                <strong>Enrollment ID:</strong> <span style="color:#2563eb; font-family:monospace; font-weight:800; font-size:1.05rem;">${escapeHtml(currentEnrollmentId)}</span><br>
                <strong>Student Name:</strong> ${escapeHtml(currentStudentName)}<br>
                <strong>Amount:</strong> ₹500<br>
                <strong>Transaction ID:</strong> ${tx ? `<code style="background:#f1f5f9; padding:2px 6px; border-radius:4px; font-weight:700;">${escapeHtml(tx)}</code>` : '<span style="color:#64748b; font-style:italic;">(Not provided — screenshot attached)</span>'}<br>
                <strong>Payment Proof:</strong> ${paymentScreenshotData ? '<span style="color:#16a34a; font-weight:700;"><i class="fas fa-check-circle"></i> Screenshot Attached</span>' : '<span style="color:#2563eb; font-weight:700;"><i class="fas fa-check-circle"></i> Transaction ID Provided</span>'}<br>
                ${paymentScreenshotData ? `<div style="margin-top:10px;"><img src="${paymentScreenshotData}" style="max-height:140px; border-radius:8px; border:1px solid #cbd5e1; display:block;"></div>` : ''}
                <strong>Status:</strong> <span style="background:#fef3c7; color:#92400e; padding:3px 10px; border-radius:6px; font-weight:800;">⏳ Verification Under Review</span>
            </div>

            <div style="background:#eff6ff; border-left:4px solid #2563eb; border-radius:8px; padding:14px 16px; margin:16px 0 0; text-align:left; color:#1e40af; font-size:0.92rem; line-height:1.6;">
                <strong><i class="fas fa-clock"></i> What happens next?</strong><br>
                1. Our admin team will verify your ₹500 UPI payment proof.<br>
                2. After we approve your account in the admin panel, your study room access will be unlocked.<br>
                3. Please try logging in after some time (usually within 15–30 minutes) using your Enrollment ID and registered Mobile Number.
            </div>
        `;
        const loginCta = document.getElementById('paymentSuccessLoginBtn');
        if (loginCta) {
            loginCta.href = `login.html?enrollment=${encodeURIComponent(currentEnrollmentId)}&mobile=${encodeURIComponent(currentStudentMobile)}&status=review`;
        }

        showToast('Payment submitted! Account will be active once approved by admin.', 'info');
        submitPaymentBtn.innerHTML = origText;
        submitPaymentBtn.disabled = false;
    });
}




// Initialize Platform Stats on Page Load
document.addEventListener("DOMContentLoaded", initPlatformStats);
