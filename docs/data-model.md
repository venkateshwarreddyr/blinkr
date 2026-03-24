# Data Model

## DynamoDB Tables

![Data Model](images/data-model.png)

## URL Lifecycle

![URL Lifecycle](images/url-lifecycle.png)

## ID Generation Flow

![ID Generation](images/id-generation.png)

**Base62 Character Set:** `0-9` + `a-z` + `A-Z` = 62 characters

| Code Length | Possible Codes | Scale |
|-------------|---------------|-------|
| 1 | 62 | — |
| 4 | 14.7M | Small |
| 6 | 56.8B | Medium |
| 7 | 3.5T | Large |
