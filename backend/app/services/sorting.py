"""Column sorting shared by the listings.

Lists are paginated by the API, so a column chosen by the user has to be sorted
here: ``"column"`` is ascending and ``"-column"`` descending. Each listing
declares the columns it accepts and keeps its usual order as the tie-breaker.
"""

from fastapi import HTTPException
from sqlalchemy import case, select
from sqlalchemy.orm import aliased

from app.models.company import Company


def _parse(sort, columns):
    key = sort.removeprefix("-")
    if key not in columns:
        raise HTTPException(422, "Coluna de ordenação inválida.")
    return columns[key], sort.startswith("-")


def ordering(sort, columns, *default):
    """ORDER BY clauses for ``sort``; empty values always come last."""
    if not sort:
        return default
    chosen, descending = _parse(sort, columns)
    expressions = chosen if isinstance(chosen, tuple) else (chosen,)
    return (
        *(
            (item.desc() if descending else item.asc()).nulls_last()
            for item in expressions
        ),
        *default,
    )


def sorted_rows(rows, sort, columns):
    """The same rule for values that only exist after the rows are built."""
    key, descending = _parse(sort, columns)
    filled = [row for row in rows if key(row) is not None]
    empty = [row for row in rows if key(row) is None]
    return sorted(filled, key=key, reverse=descending) + empty


def rank(column, values):
    """Sort codes by their place in ``values`` instead of alphabetically."""
    return case(
        {value: position for position, value in enumerate(values)},
        value=column,
        else_=len(values),
    )


def company_name(company_id):
    # An alias, because several listings already join the companies table.
    party = aliased(Company)
    return select(party.trade_name).where(party.id == company_id).scalar_subquery()
