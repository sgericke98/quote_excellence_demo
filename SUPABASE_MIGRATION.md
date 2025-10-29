# Salesforce Sentinel - Supabase Migration

This document describes the migration from hardcoded data to Supabase database integration.

## Database Schema

The migration includes the following tables:

### Core Tables
- **companies** - Stores company information
- **account_executives** - Stores account executive details
- **quotes** - Main quotes table with all quote data
- **validation_rules** - Defines validation rules and categories
- **quote_validations** - Stores validation results for each quote

### Chat Tables
- **chat_sessions** - Stores chat session information
- **chat_messages** - Stores individual chat messages

### Enums
- **quote_status** - 'auto-accept' | 'auto-fail' | 'flag-review'
- **opportunity_type** - 'New Business' | 'Expansion' | 'Renewal'
- **validation_status** - 'passed' | 'failed' | 'warning'
- **message_role** - 'user' | 'assistant'

## Database Functions

The migration includes several PostgreSQL functions for efficient data retrieval:

- `get_quotes_with_details()` - Get quotes with company and AE details
- `get_quote_statistics()` - Get aggregated quote statistics
- `get_quotes_by_account_executive()` - Get quotes grouped by AE
- `get_quote_validation_results(quote_id)` - Get validation results for a specific quote

## Edge Functions

- **quote-chat** - Handles chat functionality with AI responses

## Setup Instructions

1. **Environment Variables**
   Create a `.env.local` file with:
   ```
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_anon_key
   ```

2. **Database Migration**
   The migrations have been applied and include:
   - Table creation with proper relationships
   - Sample data population (10,000 quotes, companies, AEs)
   - Validation rules and results
   - Helper functions for data retrieval

3. **Code Changes**
   - Updated `app/page.tsx` to fetch data from Supabase
   - Updated `components/QuoteDetail.tsx` to fetch validation results
   - Updated `components/QuoteChat.tsx` to persist chat messages
   - Created `lib/supabase-service.ts` for database operations
   - Updated TypeScript types in `integrations/supabase/types.ts`

## Key Features

- **Real-time Data**: All quote data is now stored in Supabase
- **Persistent Chat**: Chat messages are saved to the database
- **Dynamic Validation**: Validation results are fetched from the database
- **Type Safety**: Full TypeScript support with generated types
- **Error Handling**: Graceful fallbacks when database is unavailable

## Data Migration

The migration includes:
- 36 companies across various industries
- 25 account executives
- 10,000 sample quotes with realistic data distribution
- 26 validation rules across 10 categories
- Validation results for all quotes

## Performance Optimizations

- Database indexes on frequently queried columns
- Efficient PostgreSQL functions for data aggregation
- Proper foreign key relationships
- Optimized queries with joins

## Next Steps

1. Set up your Supabase project
2. Configure environment variables
3. Run the application
4. Verify data is loading correctly
5. Test chat functionality
6. Customize validation rules as needed
