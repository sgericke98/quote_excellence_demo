import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import * as XLSX from 'xlsx';

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

interface ImportResult {
  success: boolean;
  message: string;
  stats: {
    companies: { imported: number; errors: number };
    accountExecutives: { imported: number; errors: number };
    quotes: { imported: number; errors: number };
  };
  errors: string[];
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    const allowedTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv'
    ];
    
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file type. Please upload Excel (.xlsx) or CSV files.' },
        { status: 400 }
      );
    }

    // Read file content
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    
    const result: ImportResult = {
      success: true,
      message: 'Import completed successfully',
      stats: {
        companies: { imported: 0, errors: 0 },
        accountExecutives: { imported: 0, errors: 0 },
        quotes: { imported: 0, errors: 0 }
      },
      errors: []
    };

    // Process Companies sheet
    if (workbook.SheetNames.includes('Companies')) {
      const companiesSheet = workbook.Sheets['Companies'];
      const companiesData = XLSX.utils.sheet_to_json(companiesSheet, { header: 1 });
      
      if (companiesData.length > 1) { // Skip header row
        const companiesResult = await processCompanies(companiesData.slice(1));
        result.stats.companies = companiesResult;
        if (companiesResult.errors > 0) {
          result.success = false;
        }
      }
    }

    // Process Account Executives sheet
    if (workbook.SheetNames.includes('Account Executives')) {
      const aeSheet = workbook.Sheets['Account Executives'];
      const aeData = XLSX.utils.sheet_to_json(aeSheet, { header: 1 });
      
      if (aeData.length > 1) { // Skip header row
        const aeResult = await processAccountExecutives(aeData.slice(1));
        result.stats.accountExecutives = aeResult;
        if (aeResult.errors > 0) {
          result.success = false;
        }
      }
    }

    // Process Quotes sheet
    if (workbook.SheetNames.includes('Quotes')) {
      const quotesSheet = workbook.Sheets['Quotes'];
      const quotesData = XLSX.utils.sheet_to_json(quotesSheet, { header: 1 });
      
      if (quotesData.length > 1) { // Skip header row
        const quotesResult = await processQuotes(quotesData.slice(1));
        result.stats.quotes = quotesResult;
        if (quotesResult.errors > 0) {
          result.success = false;
        }
      }
    }

    // Update message based on results
    const totalImported = result.stats.companies.imported + 
                         result.stats.accountExecutives.imported + 
                         result.stats.quotes.imported;
    
    if (totalImported === 0) {
      result.message = 'No data was imported. Please check your file format and data.';
      result.success = false;
    } else {
      result.message = `Successfully imported ${totalImported} records.`;
    }

    return NextResponse.json(result, { status: 200 });

  } catch (error) {
    console.error('Import error:', error);
    return NextResponse.json(
      { 
        error: 'Import failed', 
        message: error instanceof Error ? error.message : 'Unknown error',
        success: false,
        stats: {
          companies: { imported: 0, errors: 0 },
          accountExecutives: { imported: 0, errors: 0 },
          quotes: { imported: 0, errors: 0 }
        },
        errors: [error instanceof Error ? error.message : 'Unknown error']
      },
      { status: 500 }
    );
  }
}

async function processCompanies(data: any[]): Promise<{ imported: number; errors: number }> {
  let imported = 0;
  let errors = 0;

  for (const row of data) {
    try {
      // Skip empty rows
      if (!row[0] || row[0].toString().trim() === '') continue;

      const companyData = {
        name: row[0]?.toString().trim(),
        industry: row[1]?.toString().trim() || null,
        region: row[2]?.toString().trim() || 'North America',
        segment: row[3]?.toString().trim() || 'Enterprise'
      };

      // Validate required fields
      if (!companyData.name) {
        errors++;
        continue;
      }

      // Insert company
      const { error } = await supabase
        .from('companies')
        .insert([companyData]);

      if (error) {
        console.error('Company insert error:', error);
        errors++;
      } else {
        imported++;
      }
    } catch (error) {
      console.error('Company processing error:', error);
      errors++;
    }
  }

  return { imported, errors };
}

async function processAccountExecutives(data: any[]): Promise<{ imported: number; errors: number }> {
  let imported = 0;
  let errors = 0;

  for (const row of data) {
    try {
      // Skip empty rows
      if (!row[0] || row[0].toString().trim() === '') continue;

      const aeData = {
        name: row[0]?.toString().trim(),
        email: row[1]?.toString().trim() || null,
        region: row[2]?.toString().trim() || 'North America',
        is_active: row[3]?.toString().trim().toLowerCase() === 'true' || true
      };

      // Validate required fields
      if (!aeData.name) {
        errors++;
        continue;
      }

      // Insert account executive
      const { error } = await supabase
        .from('account_executives')
        .insert([aeData]);

      if (error) {
        console.error('Account Executive insert error:', error);
        errors++;
      } else {
        imported++;
      }
    } catch (error) {
      console.error('Account Executive processing error:', error);
      errors++;
    }
  }

  return { imported, errors };
}

async function processQuotes(data: any[]): Promise<{ imported: number; errors: number }> {
  let imported = 0;
  let errors = 0;

  for (const row of data) {
    try {
      // Skip empty rows
      if (!row[0] || row[0].toString().trim() === '') continue;

      // Get company and AE IDs by name lookup
      let companyId = null;
      let accountExecutiveId = null;

      if (row[4]) { // company_name
        const { data: company } = await supabase
          .from('companies')
          .select('id')
          .eq('name', row[4].toString().trim())
          .single();
        companyId = company?.id || null;
      }

      if (row[5]) { // account_executive_name
        const { data: ae } = await supabase
          .from('account_executives')
          .select('id')
          .eq('name', row[5].toString().trim())
          .single();
        accountExecutiveId = ae?.id || null;
      }

      const quoteData = {
        id: row[0]?.toString().trim(),
        opportunity_type: row[1]?.toString().trim(),
        total_value: parseFloat(row[2]) || 0,
        status: row[3]?.toString().trim(),
        company_id: companyId,
        account_executive_id: accountExecutiveId,
        industry: row[6]?.toString().trim() || null,
        region: row[7]?.toString().trim() || 'North America',
        segment: row[8]?.toString().trim() || 'Enterprise',
        currency: row[9]?.toString().trim() || 'USD',
        quantity: parseInt(row[10]) || null,
        list_price: parseFloat(row[11]) || null,
        discount_percentage: parseFloat(row[12]) || null,
        net_price: parseFloat(row[13]) || null,
        term_length: row[14]?.toString().trim() || null,
        close_date: row[15]?.toString().trim() || null,
        probability: parseInt(row[16]) || null,
        product_family: row[17]?.toString().trim() || null,
        primary_sku: row[18]?.toString().trim() || null,
        billing_cadence: row[19]?.toString().trim() || 'Annual upfront',
        channel: row[20]?.toString().trim() || 'Direct',
        data_residency: row[21]?.toString().trim() || 'US East',
        competitor: row[22]?.toString().trim() || 'Proofpoint',
        dpa_flag: row[23]?.toString().trim() || 'Not Required',
        master_terms: row[24]?.toString().trim() || 'Standard MSA v2.1',
        price_book: row[25]?.toString().trim() || 'NA Enterprise 2024',
        promo_eligibility: row[26]?.toString().trim() || 'Eligible',
        term_start: row[27]?.toString().trim() || null,
        term_end: row[28]?.toString().trim() || null,
        unit_of_measure: row[29]?.toString().trim() || 'Protected Mailboxes'
      };

      // Validate required fields
      if (!quoteData.id || !quoteData.opportunity_type || !quoteData.total_value || !quoteData.status) {
        errors++;
        continue;
      }

      // Validate enum values
      const validOpportunityTypes = ['New Business', 'Expansion', 'Renewal'];
      const validStatuses = ['auto-accept', 'auto-fail', 'flag-review'];
      
      if (!validOpportunityTypes.includes(quoteData.opportunity_type) || 
          !validStatuses.includes(quoteData.status)) {
        errors++;
        continue;
      }

      // Insert quote
      const { error } = await supabase
        .from('quotes')
        .insert([quoteData]);

      if (error) {
        console.error('Quote insert error:', error);
        errors++;
      } else {
        imported++;
      }
    } catch (error) {
      console.error('Quote processing error:', error);
      errors++;
    }
  }

  return { imported, errors };
}
