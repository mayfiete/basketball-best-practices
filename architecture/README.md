# Architecture diagrams

How the site is put together, and how it handles data.

| Diagram | The question it answers |
| --- | --- |
| [System](system.md) | What are the parts, and how do they talk to each other? |
| [Data model (ERD)](data-erd.md) | What is stored, and how does it connect? |
| [Data life cycle](data-lifecycle.md) | Who creates each record, who sees it, and when is it deleted? |

**In short:** there's no database. Words and drills are files in this repo. Records are files in one private bucket. A few things stay only on the player's phone. A player is only ever a code.

The diagrams are [Mermaid](https://mermaid.js.org), which GitHub draws by itself. The details in words are in the [main README](../README.md#architecture). When the data or the parts change, update these too.
