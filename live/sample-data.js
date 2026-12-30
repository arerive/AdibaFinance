/* Sample datasets for the static GitHub Pages version.
   Generated from the sample SQLite database (data/finance.db);
   the live app replaces these as soon as you connect a Google
   Sheet or upload an Excel/CSV file. */
const SAMPLE_DATASETS = [
  {
    "name": "accounts",
    "headers": [
      "id",
      "name",
      "type",
      "balance",
      "currency"
    ],
    "rows": [
      [
        1,
        "Maybank Savings",
        "Bank",
        12480.55,
        "MYR"
      ],
      [
        2,
        "CIMB Current",
        "Bank",
        3260.0,
        "MYR"
      ],
      [
        3,
        "Touch 'n Go eWallet",
        "E-Wallet",
        184.3,
        "MYR"
      ],
      [
        4,
        "ASB",
        "Investment",
        25100.0,
        "MYR"
      ]
    ]
  },
  {
    "name": "budgets",
    "headers": [
      "id",
      "month",
      "category",
      "budget_amount",
      "spent_amount"
    ],
    "rows": [
      [
        1,
        "2026-11",
        "Rent",
        1200.0,
        1200.0
      ],
      [
        2,
        "2026-11",
        "Utilities",
        350.0,
        220.3
      ],
      [
        3,
        "2026-11",
        "Groceries",
        800.0,
        303.8
      ],
      [
        4,
        "2026-11",
        "Food",
        400.0,
        164.9
      ],
      [
        5,
        "2026-11",
        "Transport",
        300.0,
        108.5
      ]
    ]
  },
  {
    "name": "transactions",
    "headers": [
      "id",
      "date",
      "category",
      "description",
      "account",
      "type",
      "amount",
      "notes"
    ],
    "rows": [
      [
        1,
        "2026-11-01",
        "Salary",
        "Monthly salary",
        "Maybank Savings",
        "income",
        5500.0,
        "November payroll"
      ],
      [
        2,
        "2026-11-02",
        "Rent",
        "House rent - Puchong",
        "Maybank Savings",
        "expense",
        1200.0,
        ""
      ],
      [
        3,
        "2026-11-02",
        "Utilities",
        "TNB electric bill",
        "CIMB Current",
        "expense",
        148.2,
        ""
      ],
      [
        4,
        "2026-11-03",
        "Groceries",
        "Jaya Grocer",
        "Maybank Savings",
        "expense",
        236.45,
        "Weekly groceries"
      ],
      [
        5,
        "2026-11-04",
        "Transport",
        "Grab ride",
        "Touch 'n Go eWallet",
        "expense",
        28.5,
        ""
      ],
      [
        6,
        "2026-11-05",
        "Food",
        "GrabFood - lunch",
        "Touch 'n Go eWallet",
        "expense",
        19.9,
        ""
      ],
      [
        7,
        "2026-11-06",
        "Utilities",
        "Water bill (Air Selangor)",
        "CIMB Current",
        "expense",
        42.1,
        ""
      ],
      [
        8,
        "2026-11-08",
        "Groceries",
        "99 Speedmart",
        "Maybank Savings",
        "expense",
        67.35,
        ""
      ],
      [
        9,
        "2026-11-10",
        "Internet",
        "Maxis fibre",
        "Maybank Savings",
        "expense",
        129.0,
        ""
      ],
      [
        10,
        "2026-11-12",
        "Transport",
        "Petrol - Petronas",
        "CIMB Current",
        "expense",
        80.0,
        "Full tank top-up"
      ],
      [
        11,
        "2026-11-15",
        "Freelance",
        "Freelance project payment",
        "Maybank Savings",
        "income",
        800.0,
        "Logo design"
      ],
      [
        12,
        "2026-11-16",
        "Food",
        "Family dinner - IOI Mall Puchong",
        "Maybank Savings",
        "expense",
        145.0,
        ""
      ],
      [
        13,
        "2026-11-18",
        "Shopping",
        "Shopee order",
        "Touch 'n Go eWallet",
        "expense",
        89.99,
        ""
      ],
      [
        14,
        "2026-11-20",
        "Savings",
        "Transfer to ASB",
        "ASB",
        "expense",
        500.0,
        "Monthly savings"
      ],
      [
        15,
        "2026-11-22",
        "Health",
        "Pharmacy - Watsons",
        "Maybank Savings",
        "expense",
        54.6,
        ""
      ],
      [
        16,
        "2026-11-25",
        "Utilities",
        "Mobile top-up",
        "Touch 'n Go eWallet",
        "expense",
        30.0,
        ""
      ]
    ]
  }
];
if (typeof module !== "undefined" && module.exports) module.exports = SAMPLE_DATASETS;
